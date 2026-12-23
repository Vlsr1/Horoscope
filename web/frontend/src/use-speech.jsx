import { useEffect, useState } from "react";

// Reads the forecast aloud with the speech engine built into the browser.
export function useSpeech() {
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  const [status, setStatus] = useState("idle");

  useEffect(() => {
    if (!supported) {
      return undefined;
    }
    // Leaving the page or switching the sign must not leave a voice talking.
    return () => window.speechSynthesis.cancel();
  }, [supported]);

  function stop() {
    if (!supported) {
      return;
    }
    window.speechSynthesis.cancel();
    setStatus("idle");
  }

  function speak(text, language) {
    const engine = window.speechSynthesis;
    const lang = language === "ru" ? "ru-RU" : "en-GB";
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 1;
    const voices = engine.getVoices();
    const voice = voices.find((candidate) => candidate.lang.replace("_", "-").toLowerCase() === lang.toLowerCase()) ??
      voices.find((candidate) => candidate.lang.toLowerCase().startsWith(lang.slice(0, 2)));
    if (voice) {
      utterance.voice = voice;
    }
    utterance.onend = () => setStatus("idle");
    utterance.onerror = (event) => {
      if (event.error !== "interrupted" && event.error !== "canceled") {
        setStatus("idle");
      }
    };
    engine.cancel();
    engine.speak(utterance);
    setStatus("speaking");
  }

  function toggle(text, language) {
    if (status === "speaking") {
      window.speechSynthesis.pause();
      setStatus("paused");
    } else if (status === "paused") {
      window.speechSynthesis.resume();
      setStatus("speaking");
    } else {
      speak(text, language);
    }
  }

  return { supported, status, toggle, stop };
}
