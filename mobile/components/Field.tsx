import { useState } from "react";
import { StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle } from "react-native";
import { inputFix, radii, role, space, text } from "../lib/theme";

interface FieldProps extends Omit<TextInputProps, "style"> {
  /** Sits above the box. A placeholder is only ever an example, never the label */
  label: string;
  /** Clay sentence 8 below the box; the box border turns clay too */
  error?: string;
  /** Muted sentence 8 below the box, replaced by the error when there is one */
  helper?: string;
  /** Only read aloud, for a box whose meaning is clear from the heading above it */
  hideLabel?: boolean;
  /** For a box that isn't one line: a multi-line step, a bigger title */
  inputStyle?: StyleProp<TextStyle>;
}

/** Labeled text input: 52 tall, paper fill, outline border, green when focused. */
export function Field({ label, error, helper, hideLabel, inputStyle, onFocus, onBlur, ...input }: FieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      {hideLabel ? null : <Text style={[text.smallStrong, styles.label]}>{label}</Text>}
      <TextInput
        {...input}
        accessibilityLabel={label}
        accessibilityHint={error ?? helper}
        placeholderTextColor={role.muted}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[styles.input, !input.multiline && inputFix.singleLine, inputStyle, focused && styles.focused, !!error && styles.errorBox]}
      />
      {error ? (
        <Text style={[text.small, styles.error]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : helper ? (
        <Text style={[text.small, { color: role.muted }]}>{helper}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space[2] },
  errorBox: { borderColor: role.clay },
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
