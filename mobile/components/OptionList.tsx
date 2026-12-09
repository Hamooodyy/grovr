import type { ReactNode } from "react";
import { View } from "react-native";
import { role } from "../lib/theme";

/** Hairline above the first OptionRow. */
export function OptionList({ children }: { children: ReactNode }) {
  return <View style={{ borderTopWidth: 1, borderTopColor: role.line }}>{children}</View>;
}
