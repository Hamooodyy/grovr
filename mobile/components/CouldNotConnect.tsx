import { space } from "../lib/theme";
import { Button } from "./Button";
import { LogoScreen } from "./LogoScreen";

/** Full-screen error when the app can't reach the server at startup. */
export function CouldNotConnect({ onRetry }: { onRetry: () => void }) {
  return (
    <LogoScreen title="Couldn't connect" titleStyle="title" headingGap={space[6]}>
      <Button title="Try again" onPress={onRetry} />
    </LogoScreen>
  );
}
