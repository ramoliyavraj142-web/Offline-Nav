import * as FileSystem from "expo-file-system/legacy";
import { Accelerometer, Gyroscope, Magnetometer } from "expo-sensors";
import { useModel } from '../../hooks/useModel';
import * as Sharing from "expo-sharing";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

export default function App() {
  const [accel, setAccel] = useState({ x: 0, y: 0, z: 0 });
  const [gyro, setGyro] = useState({ x: 0, y: 0, z: 0 });
  const [magnet, setMagnet] = useState({ x: 0, y: 0, z: 0 });
  const [isRecording, setIsRecording] = useState(false);
  const [recordCount, setRecordCount] = useState(0);
  const { isReady, predict } = useModel();
  const [activity, setActivity] = useState('unknown');
  const dataRef = useRef<string[]>([]);
  const accelRef = useRef({ x: 0, y: 0, z: 0 });
  const gyroRef = useRef({ x: 0, y: 0, z: 0 });
  const magnetRef = useRef({ x: 0, y: 0, z: 0 });

  useEffect(() => {
    Accelerometer.setUpdateInterval(500);
    const accelSub = Accelerometer.addListener((data) => {
      setAccel(data);
      accelRef.current = data;
    });

    Gyroscope.setUpdateInterval(500);
    const gyroSub = Gyroscope.addListener((data) => {
      setGyro(data);
      gyroRef.current = data;
    });

    Magnetometer.setUpdateInterval(500);
    const magnetSub = Magnetometer.addListener((data) => {
      setMagnet(data);
      magnetRef.current = data;
    });

    return () => {
      accelSub.remove();
      gyroSub.remove();
      magnetSub.remove();
    };
  }, []);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (isRecording) {
      interval = setInterval(() => {
        const row = `${Date.now()},${accelRef.current.x},${accelRef.current.y},${accelRef.current.z},${gyroRef.current.x},${gyroRef.current.y},${gyroRef.current.z},${magnetRef.current.x},${magnetRef.current.y},${magnetRef.current.z}`;
        dataRef.current.push(row);
        setRecordCount((prev) => prev + 1);
        const prediction = predict([
          accelRef.current.x, accelRef.current.y, accelRef.current.z,
          gyroRef.current.x, gyroRef.current.y, gyroRef.current.z,
          magnetRef.current.x, magnetRef.current.y, magnetRef.current.z
        ]);
        setActivity(prediction);
      }, 500);
    }
    return () => clearInterval(interval);
  }, [isRecording]);

  const saveCSV = async () => {
    try {
      const header = "timestamp,ax,ay,az,gx,gy,gz,mx,my,mz";
      const csv = header + "\n" + dataRef.current.join("\n");
      const docDir = (FileSystem as any).documentDirectory as string;
      const path = docDir + "sensor_data.csv";
      await FileSystem.writeAsStringAsync(path, csv);
      await Sharing.shareAsync(path, {
        mimeType: "text/csv",
        dialogTitle: "Save Sensor Data",
        UTI: "public.comma-separated-values-text",
      });
      dataRef.current = [];
      setRecordCount(0);
    } catch (e) {
      Alert.alert("❌ Error", String(e));
    }
  };

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>📡 Sensor Data Collector</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>🏃 Accelerometer</Text>
        <Text style={styles.data}>X: {accel.x.toFixed(4)}</Text>
        <Text style={styles.data}>Y: {accel.y.toFixed(4)}</Text>
        <Text style={styles.data}>Z: {accel.z.toFixed(4)}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>🔄 Gyroscope</Text>
        <Text style={styles.data}>X: {gyro.x.toFixed(4)}</Text>
        <Text style={styles.data}>Y: {gyro.y.toFixed(4)}</Text>
        <Text style={styles.data}>Z: {gyro.z.toFixed(4)}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>🧲 Magnetometer</Text>
        <Text style={styles.data}>X: {magnet.x.toFixed(4)}</Text>
        <Text style={styles.data}>Y: {magnet.y.toFixed(4)}</Text>
        <Text style={styles.data}>Z: {magnet.z.toFixed(4)}</Text>
      </View>

      {/* AI Activity Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>🧠 AI Activity</Text>
        <Text style={styles.data}>
          Detected: {activity.toUpperCase()}
        </Text>
        <Text style={styles.data}>
          Model: {isReady ? '✅ Ready' : '⏳ Loading'}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>📊 Recording</Text>
        <Text style={styles.data}>Records: {recordCount}</Text>
        <Text style={styles.data}>
          Status: {isRecording ? "🔴 Recording..." : "⏹️ Stopped"}
        </Text>
      </View>

      <TouchableOpacity
        style={[styles.button, isRecording ? styles.stopBtn : styles.startBtn]}
        onPress={() => setIsRecording(!isRecording)}
      >
        <Text style={styles.buttonText}>
          {isRecording ? "⏹️ Stop Recording" : "🔴 Start Recording"}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.button, styles.saveBtn]}
        onPress={saveCSV}
      >
        <Text style={styles.buttonText}>💾 Save CSV File</Text>
      </TouchableOpacity>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
    padding: 20,
    paddingTop: 60,
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#fff",
    marginBottom: 20,
    textAlign: "center",
  },
  card: {
    backgroundColor: "#1a1a1a",
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: "#00ff88",
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#00ff88",
    marginBottom: 8,
  },
  data: {
    fontSize: 16,
    color: "#fff",
    marginBottom: 4,
  },
  button: {
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
    marginBottom: 12,
  },
  startBtn: { backgroundColor: "#00ff88" },
  stopBtn: { backgroundColor: "#ff4444" },
  saveBtn: { backgroundColor: "#0088ff" },
  buttonText: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#000",
  },
});