import { useEffect, useMemo, useState } from "react";
import { Text, type TextStyle } from "react-native";

/**
 * Reveals a reply a few words at a time (about half a second in total), so it
 * reads as being written rather than popping in. Hidden words are already laid
 * out (just transparent), so the text never reflows while it reveals.
 */

const TOTAL_MS = 500;
const TICK_MS = 30;

interface RevealTextProps {
  text: string;
  style: TextStyle;
  animate: boolean; // only the newest reply animates; older ones show in full
  onDone?: () => void;
}

export function RevealText({ text, style, animate, onDone }: RevealTextProps) {
  const words = useMemo(() => text.split(/(\s+)/), [text]); // keeps the spaces
  const [shown, setShown] = useState(animate ? 0 : words.length);

  useEffect(() => {
    if (!animate) {
      setShown(words.length);
      return;
    }
    const perTick = Math.max(1, Math.ceil(words.length / (TOTAL_MS / TICK_MS)));
    let count = 0;
    const timer = setInterval(() => {
      count = Math.min(words.length, count + perTick);
      setShown(count);
      if (count >= words.length) {
        clearInterval(timer);
        onDone?.();
      }
    }, TICK_MS);
    return () => clearInterval(timer);
    // onDone is a one-time callback for this reveal; re-running on its identity would restart it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animate, words]);

  return (
    <Text style={style}>
      {words.map((w, i) => (
        <Text key={i} style={i < shown ? undefined : { color: "transparent" }}>
          {w}
        </Text>
      ))}
    </Text>
  );
}
