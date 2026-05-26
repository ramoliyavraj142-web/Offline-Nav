import { useEffect, useRef, useState } from "react";

export function useModel() {
  const [isReady, setIsReady] = useState(false);
  const stepCountRef = useRef(0);
  const isStepRef = useRef(false);

  useEffect(() => {
    setIsReady(true);
  }, []);

  const predict = (sensorData: number[]): string => {
    const [ax, ay, az, gx, gy, gz] = sensorData;
    const totalAccel = Math.sqrt(ax * ax + ay * ay + az * az);
    const dynamicAccel = Math.abs(totalAccel - 1.0);
    const totalGyro = Math.sqrt(gx * gx + gy * gy + gz * gz);

    if (dynamicAccel < 0.05 && totalGyro < 0.05) return "standing";
    if (dynamicAccel < 0.15 && totalGyro < 0.2) return "vehicle";
    if (totalGyro > 0.8) return "turning";
    if (dynamicAccel > 1.2) return "running";
    if (dynamicAccel > 0.08) return "walking";
    return "standing";
  };

  const detectStep = (sensorData: number[]): boolean => {
    const [ax, ay, az] = sensorData;
    const totalAccel = Math.sqrt(ax * ax + ay * ay + az * az);
    const dynamicAccel = Math.abs(totalAccel - 1.0);

    if (dynamicAccel > 0.15 && !isStepRef.current) {
      isStepRef.current = true;
      stepCountRef.current += 1;
      return true;
    } else if (dynamicAccel < 0.08) {
      isStepRef.current = false;
    }
    return false;
  };

  const getStepCount = (): number => stepCountRef.current;

  const resetSteps = (): void => {
    stepCountRef.current = 0;
  };

  return { isReady, predict, detectStep, getStepCount, resetSteps };
}
