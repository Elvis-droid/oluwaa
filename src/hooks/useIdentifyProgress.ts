import { useEffect, useState } from "react";
import { IdentifyProgress, getIdentifyProgress, subscribeIdentifyProgress } from "../services/identify";

export function useIdentifyProgress(): IdentifyProgress {
  const [progress, setProgress] = useState(getIdentifyProgress());
  useEffect(() => subscribeIdentifyProgress(setProgress), []);
  return progress;
}
