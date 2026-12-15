export function speak(text: string, language: string, volume: number, pitch = 1, rate = 1) {
  if (!("speechSynthesis" in window)) return false;
  const line = new SpeechSynthesisUtterance(text);
  line.lang = language;
  line.volume = volume;
  line.pitch = pitch;
  line.rate = rate;
  const voice = speechSynthesis.getVoices().find((candidate) =>
    candidate.localService && candidate.lang.toLowerCase().startsWith(language.toLowerCase()));
  if (!voice) return false;
  line.voice = voice;
  speechSynthesis.cancel();
  speechSynthesis.speak(line);
  return true;
}
