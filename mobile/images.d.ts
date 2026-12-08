// Lets TypeScript understand image imports (e.g. `import logo from "./assets/logo.png"`)
declare module "*.png" {
  const source: import("react-native").ImageSourcePropType;
  export default source;
}
