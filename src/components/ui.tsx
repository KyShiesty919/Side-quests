import { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from "react-native";
import { C } from "../lib/theme";

export function Btn({ label, onPress, ghost, busy, style }: {
  label: string; onPress: () => void; ghost?: boolean; busy?: boolean; style?: ViewStyle;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => [s.btn, ghost && s.ghost, pressed && { opacity: 0.8 }, style]}
      accessibilityRole="button"
    >
      {busy ? <ActivityIndicator color={ghost ? C.white : C.hud} /> :
        <Text style={[s.btnT, ghost && { color: C.white }]}>{label.toUpperCase()}</Text>}
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={s.label}>{props.label}</Text>
      <TextInput placeholderTextColor="#9CA1BB" {...props} style={[s.input, props.multiline && { minHeight: 80 }]} />
    </View>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={s.title}>{children}</Text>;
}

export const s = StyleSheet.create({
  btn: { minHeight: 48, paddingHorizontal: 18, borderRadius: 10, backgroundColor: C.pink, alignItems: "center", justifyContent: "center" },
  ghost: { backgroundColor: C.hud2 },
  btnT: { color: C.hud, fontWeight: "800", fontSize: 15, letterSpacing: 0.5 },
  label: { fontSize: 13, fontWeight: "700", color: C.mute, marginBottom: 6 },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.panel, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: C.ink },
  title: { fontSize: 30, fontWeight: "900", color: C.ink, letterSpacing: 0.3, textTransform: "uppercase" },
  screen: { flex: 1, backgroundColor: C.bg },
  pad: { padding: 20, gap: 4 },
  err: { color: "#C62A5A", marginTop: 10, fontWeight: "600" },
  muted: { color: C.mute, fontSize: 15, lineHeight: 21 },
});
