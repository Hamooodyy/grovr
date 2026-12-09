import { useState } from "react";
import { StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { radii, role, space, text } from "../lib/theme";

interface FieldProps extends Omit<TextInputProps, "style"> {
  /** Sits above the box. A placeholder is only ever an example, never the label */
  label: string;
  /** Clay sentence 8 below the box */
  error?: string;
  /** Only read aloud, for a box whose meaning is clear from the heading above it */
  hideLabel?: boolean;
}

/** Labeled text input: 52 tall, paper fill, outline border, green when focused. */
export function Field({ label, error, hideLabel, onFocus, onBlur, ...input }: FieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      {hideLabel ? null : <Text style={[text.smallStrong, styles.label]}>{label}</Text>}
      <TextInput
        {...input}
        accessibilityLabel={label}
        placeholderTextColor={role.muted}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[styles.input, focused && styles.focused]}
      />
      {error ? <Text style={[text.small, styles.error]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space[2] },
  label: { color: role.ink },
  input: {
    ...text.body,
    height: 52,
    paddingHorizontal: space[4],
    paddingVertical: 0,
    borderWidth: 1,
    borderColor: role.outline,
    borderRadius: radii.control,
    backgroundColor: role.paper,
    color: role.ink,
  },
  focused: { borderColor: role.green },
  error: { color: role.clay },
});
