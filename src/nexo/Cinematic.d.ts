declare const Cinematic: (props: {
  name: string;
  skipLabel: string;
  playLabel: string;
  fallback: { title: string; text: string };
  sourceBase?: string;
  initiallyMuted?: boolean;
  onDone: () => void;
}) => import("react").ReactElement;
export default Cinematic;
