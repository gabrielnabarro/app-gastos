import * as ExpoAudio from "expo-audio";
import * as FileSystem from "expo-file-system";
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { showAlert } from "../utils/alert";

export { showAlert };

// 1. Sanitización de la API Key para evitar caracteres invisibles
const GEMINI_API_KEY = (process.env.EXPO_PUBLIC_GEMINI_API_KEY || "")
  .trim()
  .replace(/['"]/g, "");

// 2. Prioridad de modelo invertida para máxima velocidad
const GEMINI_MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash"];
const RETRYABLE_STATUS = [429, 500, 503, 504];
const MIN_RECORDING_MS = 1500;

// 3. Compresión agresiva de audio (16000 bps) para reducir la latencia de subida
const RECORDING_OPTIONS: ExpoAudio.RecordingOptions = {
  extension: Platform.OS === "ios" ? ".wav" : ".aac",
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 16000,
  android: {
    extension: ".aac",
    outputFormat: "aac_adts",
    audioEncoder: "aac",
  },
  ios: {
    outputFormat: ExpoAudio.IOSOutputFormat.LINEARPCM,
    audioQuality: ExpoAudio.AudioQuality.LOW,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  web: { mimeType: "audio/webm", bitsPerSecond: 16000 },
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const toLocalISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;

function getSupportedWebMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.split(",")[1];
      if (!base64) {
        reject(new Error("No se pudo leer el audio grabado."));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () =>
      reject(new Error("Error al convertir el audio grabado."));
    reader.readAsDataURL(blob);
  });
}

async function callGemini(body: object) {
  let lastError = "error desconocido";
  for (const model of GEMINI_MODELS) {
    for (let intento = 0; intento < 3; intento++) {
      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": GEMINI_API_KEY,
            },
            body: JSON.stringify(body),
          },
        );
        const data = await response.json();
        if (response.ok && !data.error) return data;

        lastError = `Gemini (${response.status}): ${data?.error?.message ?? "error desconocido"}`;
        if (!RETRYABLE_STATUS.includes(response.status)) {
          if (response.status === 404) break;
          throw new Error(lastError);
        }
      } catch (e: any) {
        if (e?.message?.startsWith("Gemini (")) throw e;
        lastError = e?.message ?? lastError;
      }
      // 4. Reducción del ciclo de espera de red (de 800ms a 300ms base)
      await sleep(300 * 2 ** intento);
    }
  }
  throw new Error(
    `${lastError}\n\nEl servicio de IA está saturado. Probá de nuevo en unos segundos.`,
  );
}

export interface Category {
  id: string;
  name: string;
  icon: string | null;
}

export interface ExpenseResult {
  description: string;
  amount: string;
  date: Date;
  categoryId: string;
}

export function useVoiceExpense(categorias: Category[]) {
  const audioRecorder = ExpoAudio.useAudioRecorder(RECORDING_OPTIONS);

  const isHolding = useRef(false);
  const isStartingRef = useRef(false);
  const isRecordingRef = useRef(false);
  const pressStartTime = useRef<number>(0);

  // Refs exclusivos para grabación nativa del navegador (MediaRecorder)
  const webMediaRecorderRef = useRef<MediaRecorder | null>(null);
  const webStreamRef = useRef<MediaStream | null>(null);
  const webChunksRef = useRef<BlobPart[]>([]);

  const [isRecordingUI, setIsRecordingUI] = useState(false);
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);

  const stopWebStream = () => {
    if (webStreamRef.current) {
      webStreamRef.current.getTracks().forEach((track) => track.stop());
      webStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (
        webMediaRecorderRef.current &&
        webMediaRecorderRef.current.state !== "inactive"
      ) {
        webMediaRecorderRef.current.stop();
      }
      stopWebStream();
    };
  }, []);

  const releaseAudioSession = async () => {
    if (Platform.OS === "web") return;
    try {
      await ExpoAudio.setAudioModeAsync({ allowsRecording: false });
    } catch (e) {
      console.warn("No se pudo liberar la sesión de audio:", e);
    }
  };

  const startWebRecording = async () => {
    if (typeof window === "undefined" || typeof navigator === "undefined") {
      throw new Error("Entorno de navegador no disponible.");
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error(
        window.isSecureContext === false
          ? "El navegador requiere HTTPS o localhost para usar el micrófono."
          : "Tu navegador no soporta grabación de audio.",
      );
    }

    if (typeof MediaRecorder === "undefined") {
      throw new Error("Tu navegador no soporta MediaRecorder para grabar audio.");
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err: any) {
      if (
        err?.name === "NotAllowedError" ||
        err?.name === "PermissionDeniedError"
      ) {
        throw new Error(
          "Permiso de micrófono denegado. Habilitalo desde el ícono del candado en la barra de direcciones.",
        );
      }
      if (err?.name === "NotFoundError") {
        throw new Error("No se encontró ningún micrófono conectado.");
      }
      throw new Error(err?.message || "No se pudo acceder al micrófono.");
    }

    webStreamRef.current = stream;
    webChunksRef.current = [];

    const mimeType = getSupportedWebMimeType();
    const recorderOptions: MediaRecorderOptions = mimeType
      ? { mimeType, audioBitsPerSecond: 16000 }
      : { audioBitsPerSecond: 16000 };

    const recorder = new MediaRecorder(stream, recorderOptions);
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        webChunksRef.current.push(event.data);
      }
    };

    webMediaRecorderRef.current = recorder;
    recorder.start();
    pressStartTime.current = Date.now();
    isRecordingRef.current = true;
    setIsRecordingUI(true);
  };

  const stopWebRecording = (): Promise<{ base64: string; mimeType: string }> => {
    return new Promise((resolve, reject) => {
      const recorder = webMediaRecorderRef.current;
      if (!recorder) {
        stopWebStream();
        reject(new Error("No hay una grabación activa."));
        return;
      }

      const fallbackMime = recorder.mimeType || "audio/webm";

      recorder.onstop = async () => {
        try {
          stopWebStream();
          webMediaRecorderRef.current = null;
          const chunks = webChunksRef.current;
          webChunksRef.current = [];

          const blob = new Blob(chunks, { type: fallbackMime });
          if (blob.size === 0) {
            reject(new Error("No se capturó audio desde el micrófono."));
            return;
          }

          const base64 = await blobToBase64(blob);
          const cleanMimeType = (blob.type || fallbackMime).split(";")[0];
          resolve({ base64, mimeType: cleanMimeType || "audio/webm" });
        } catch (err) {
          reject(err);
        }
      };

      recorder.onerror = () => {
        stopWebStream();
        webMediaRecorderRef.current = null;
        reject(new Error("Error al finalizar la grabación en el navegador."));
      };

      if (recorder.state !== "inactive") {
        recorder.stop();
      } else {
        stopWebStream();
        webMediaRecorderRef.current = null;
        reject(new Error("La grabación no estaba activa."));
      }
    });
  };

  const startRecording = async () => {
    if (isRecordingRef.current || isStartingRef.current || isProcessingVoice)
      return;

    if (categorias.length === 0) {
      showAlert(
        "Atención",
        "Debes crear categorías antes de agregar gastos.",
      );
      return;
    }

    isHolding.current = true;
    isStartingRef.current = true;

    try {
      if (Platform.OS === "web") {
        await startWebRecording();
        return;
      }

      const { granted } = await ExpoAudio.requestRecordingPermissionsAsync();
      if (!granted) {
        isHolding.current = false;
        showAlert(
          "Permiso denegado",
          "Ve a la Configuración de tu celular y activa el Micrófono.",
        );
        return;
      }

      await ExpoAudio.setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });

      await audioRecorder.prepareToRecordAsync();

      if (!isHolding.current) {
        await audioRecorder.stop().catch(() => {});
        await releaseAudioSession();
        return;
      }

      audioRecorder.record();
      pressStartTime.current = Date.now();
      isRecordingRef.current = true;
      setIsRecordingUI(true);
    } catch (err: any) {
      console.error("Error al iniciar grabación:", err);
      isHolding.current = false;
      isRecordingRef.current = false;
      setIsRecordingUI(false);
      if (Platform.OS === "web") {
        stopWebStream();
        webMediaRecorderRef.current = null;
      } else {
        await audioRecorder.stop().catch(() => {});
        await releaseAudioSession();
      }
      showAlert(
        "No se pudo iniciar la grabación",
        err?.message || "No se pudo encender el micrófono.",
      );
    } finally {
      isStartingRef.current = false;
    }
  };

  const stopRecordingAndProcess = async (): Promise<ExpenseResult | null> => {
    isHolding.current = false;
    if (!isRecordingRef.current) return null;

    isRecordingRef.current = false;
    setIsRecordingUI(false);
    const pressDuration = Date.now() - pressStartTime.current;

    let base64Audio = "";
    let mimeType = "audio/aac";

    if (Platform.OS === "web") {
      let webAudioPromise: Promise<{ base64: string; mimeType: string }>;
      try {
        webAudioPromise = stopWebRecording();
      } catch (err: any) {
        showAlert("Error de grabación", err?.message || "No se pudo detener.");
        return null;
      }

      if (pressDuration < MIN_RECORDING_MS) {
        await webAudioPromise.catch(() => {});
        showAlert(
          "Audio muy corto",
          "Graba por al menos 1.5 segundos para dictar tu gasto.",
        );
        return null;
      }

      setIsProcessingVoice(true);
      try {
        if (!GEMINI_API_KEY) {
          throw new Error(
            "Falta configurar la API Key de Gemini en tu archivo .env",
          );
        }
        const webAudio = await webAudioPromise;
        base64Audio = webAudio.base64;
        mimeType = webAudio.mimeType;
      } catch (err: any) {
        setIsProcessingVoice(false);
        showAlert(
          "No se pudo procesar",
          err?.message || "Error leyendo el audio grabado.",
        );
        return null;
      }
    } else {
      try {
        await audioRecorder.stop();
      } catch (e) {
        console.warn("Error al detener la grabación:", e);
      }
      await releaseAudioSession();

      if (pressDuration < MIN_RECORDING_MS) {
        showAlert(
          "Audio muy corto",
          "Mantén presionado el botón por más de 1.5 segundos para dictar tu gasto.",
        );
        return null;
      }

      setIsProcessingVoice(true);
      try {
        if (!GEMINI_API_KEY) {
          throw new Error(
            "Falta configurar la API Key de Gemini en tu archivo .env",
          );
        }

        const uri = audioRecorder.uri;
        if (!uri) throw new Error("El sistema no guardó el archivo de audio.");

        base64Audio = await FileSystem.readAsStringAsync(uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        mimeType = uri.toLowerCase().endsWith(".wav")
          ? "audio/wav"
          : "audio/aac";
      } catch (err: any) {
        setIsProcessingVoice(false);
        showAlert(
          "No se pudo procesar",
          err?.message || "Error leyendo el archivo de audio.",
        );
        return null;
      }
    }

    try {
      const fechaHoy = toLocalISODate(new Date());
      const nombresCategorias = categorias.map((c) => c.name).join(", ");

      // 5. Prompt minimizado para acelerar la latencia de análisis semántico
      const prompt = `Analiza el audio y extrae gasto. Hoy: ${fechaHoy}. Categorías: ${nombresCategorias}.
Responde SOLO JSON válido: {"description":"texto","amount":numero,"date":"YYYY-MM-DD","category":"nombre"}`;

      const data = await callGemini({
        contents: [
          {
            parts: [
              { text: prompt },
              { inlineData: { mimeType, data: base64Audio } },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0,
        },
      });

      let jsonText: string = (data.candidates?.[0]?.content?.parts ?? [])
        .map((p: any) => p.text ?? "")
        .join("");

      const jsonStart = jsonText.indexOf("{");
      const jsonEnd = jsonText.lastIndexOf("}");

      if (jsonStart === -1 || jsonEnd === -1) {
        throw new Error("La IA no devolvió un formato JSON válido.");
      }

      jsonText = jsonText.substring(jsonStart, jsonEnd + 1);
      const gastoIA = JSON.parse(jsonText);

      const monto = Number(gastoIA.amount);
      if (!Number.isFinite(monto)) {
        throw new Error("No se pudo entender el monto. Intenta de nuevo.");
      }

      const normalizarCategoria = (valor: string) =>
        valor
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .trim();

      const categoriaHablada = normalizarCategoria(
        String(gastoIA.category ?? ""),
      );
      const categoriaEncontrada =
        categorias.find(
          (categoria) =>
            normalizarCategoria(categoria.name) === categoriaHablada,
        ) ??
        categorias.find((categoria) => {
          const nombre = normalizarCategoria(categoria.name);
          return (
            nombre.length > 2 &&
            (categoriaHablada.includes(nombre) ||
              nombre.includes(categoriaHablada))
          );
        });

      return {
        description: String(gastoIA.description ?? ""),
        amount: String(monto),
        date: gastoIA.date ? new Date(gastoIA.date + "T00:00:00") : new Date(),
        categoryId: categoriaEncontrada?.id ?? "",
      };
    } catch (err: any) {
      console.error("Error procesando voz", err);
      showAlert(
        "No se pudo procesar",
        err?.message ||
          "Asegúrate de hablar claro e indicar monto y descripción.",
      );
      return null;
    } finally {
      setIsProcessingVoice(false);
    }
  };

  return {
    isRecordingUI,
    isProcessingVoice,
    startRecording,
    stopRecordingAndProcess,
  };
}
