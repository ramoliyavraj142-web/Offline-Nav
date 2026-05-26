import { useModel } from "@/hooks/useModel";
import * as Location from "expo-location";
import { Accelerometer, Gyroscope, Magnetometer } from "expo-sensors";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { WebView } from "react-native-webview";

const STEP_WALK = 0.00000728;
const STEP_RUN = 0.00001456;

function getDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const getEmoji = (act: string) =>
  ({
    walking: "🚶",
    running: "🏃",
    standing: "🧍",
    turning: "↩️",
    vehicle: "🚗",
  })[act] ?? "❓";
const getActivityColor = (act: string) =>
  ({
    walking: "#00ff88",
    running: "#ff6b00",
    standing: "#0088ff",
    turning: "#ffdd00",
    vehicle: "#ff00ff",
  })[act] ?? "#888";
const getDirection = (h: number) => {
  if (h >= 337.5 || h < 22.5) return "⬆️ N";
  if (h < 67.5) return "↗️ NE";
  if (h < 112.5) return "➡️ E";
  if (h < 157.5) return "↘️ SE";
  if (h < 202.5) return "⬇️ S";
  if (h < 247.5) return "↙️ SW";
  if (h < 292.5) return "⬅️ W";
  return "↖️ NW";
};

const formatManeuver = (type: string, mod: string): string => {
  if (type === "turn" && mod === "left") return "↩️ Turn Left";
  if (type === "turn" && mod === "right") return "↪️ Turn Right";
  if (type === "turn" && mod === "slight left") return "↖️ Slight Left";
  if (type === "turn" && mod === "slight right") return "↗️ Slight Right";
  if (type === "turn" && mod === "sharp left") return "⬅️ Sharp Left";
  if (type === "turn" && mod === "sharp right") return "➡️ Sharp Right";
  if (type === "continue") return "⬆️ Continue";
  if (type === "arrive") return "🎯 Arrived!";
  if (type === "depart") return "🚶 Start walking";
  if (type === "new name") return "⬆️ Continue";
  if (type === "end of road" && mod === "left") return "↩️ Turn Left at end";
  if (type === "end of road" && mod === "right") return "↪️ Turn Right at end";
  if (type === "fork" && mod === "left") return "↖️ Keep Left";
  if (type === "fork" && mod === "right") return "↗️ Keep Right";
  if (type === "roundabout") return "🔄 Enter Roundabout";
  if (type === "rotary") return "🔄 Enter Rotary";
  if (type === "uturn") return "↩️ Make U-Turn";
  return "⬆️ Continue";
};

// leaflet-bundle.json thi load thase - zero internet needed for map library
const leafletBundle = require("../../assets/leaflet-bundle.json");

const getMapHTML = (lat: number, lng: number) => `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>
${leafletBundle.css}
html,body,#map{margin:0;padding:0;width:100%;height:100%;background:#1a1a2e;}
.cursor-dot{width:30px;height:30px;border-radius:50%;border:3px solid #00ff88;background:rgba(0,255,136,0.25);position:absolute;transform:translate(-50%,-50%);pointer-events:none;}
.cursor-inner{width:10px;height:10px;border-radius:50%;background:#00ff88;position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);}
.dest-marker{width:20px;height:20px;border-radius:50%;background:#ff4444;border:3px solid #fff;position:absolute;transform:translate(-50%,-50%);pointer-events:none;}
</style>
</head><body>
<div id="map"></div>
<script>
${leafletBundle.js}
</script>
<script>
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({iconUrl:'',shadowUrl:'',iconSize:[0,0]});

var map, marker, destMarker, routeLine, walkedLine;
var walkedCoords = [[${lat},${lng}]];

map = L.map('map',{zoomControl:true,attributionControl:false}).setView([${lat},${lng}],16);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19}).addTo(map);

var cursorEl = document.createElement('div');
cursorEl.className='cursor-dot';
var innerEl = document.createElement('div');
innerEl.className='cursor-inner';
cursorEl.appendChild(innerEl);
var cursorIcon = L.divIcon({html:cursorEl,iconSize:[30,30],iconAnchor:[15,15],className:''});
marker = L.marker([${lat},${lng}],{icon:cursorIcon,zIndexOffset:1000}).addTo(map);

map.on('click',function(e){
  window.ReactNativeWebView.postMessage(JSON.stringify({type:'mapTap',lat:e.latlng.lat,lng:e.latlng.lng}));
});

window.ReactNativeWebView.postMessage(JSON.stringify({type:'ready'}));

window.updateLocation=function(lat,lng,color){
  if(!marker)return;
  marker.setLatLng([lat,lng]);
  cursorEl.style.borderColor=color;
  innerEl.style.background=color;
  walkedCoords.push([lat,lng]);
  if(walkedLine)map.removeLayer(walkedLine);
  walkedLine=L.polyline(walkedCoords,{color:color,weight:4,opacity:0.8}).addTo(map);
  map.panTo([lat,lng],{animate:true,duration:0.3});
};

window.setDestination=function(lat,lng){
  if(destMarker)map.removeLayer(destMarker);
  var destEl=document.createElement('div');
  destEl.className='dest-marker';
  var destIcon=L.divIcon({html:destEl,iconSize:[20,20],iconAnchor:[10,10],className:''});
  destMarker=L.marker([lat,lng],{icon:destIcon}).addTo(map);
};

window.setRoute=function(coords){
  if(routeLine)map.removeLayer(routeLine);
  routeLine=L.polyline(coords,{color:'#4488ff',weight:5,opacity:0.85}).addTo(map);
};

window.clearRoute=function(){
  if(destMarker){map.removeLayer(destMarker);destMarker=null;}
  if(routeLine){map.removeLayer(routeLine);routeLine=null;}
  if(marker)walkedCoords=[[marker.getLatLng().lat,marker.getLatLng().lng]];
  if(walkedLine){map.removeLayer(walkedLine);walkedLine=null;}
};

window.moveToLocation=function(lat,lng){
  if(!map)return;
  map.setView([lat,lng],16);
  if(marker)marker.setLatLng([lat,lng]);
  walkedCoords=[[lat,lng]];
};
</script>
</body></html>`;

export default function MapScreen() {
  const [location, setLocation] = useState({
    latitude: 23.0225,
    longitude: 72.5714,
  });
  const [destination, setDestination] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [routeSteps, setRouteSteps] = useState<any[]>([]);
  const [currentInstruction, setCurrentInstruction] = useState("");
  const [activity, setActivity] = useState("unknown");
  const [isTracking, setIsTracking] = useState(false);
  const [stepCount, setStepCount] = useState(0);
  const [heading, setHeading] = useState(0);
  const [distance, setDistance] = useState<number | null>(null);
  const [isLoadingRoute, setIsLoadingRoute] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  const { isReady, predict, detectStep, getStepCount } = useModel();
  const accelRef = useRef({ x: 0, y: 0, z: 0 });
  const gyroRef = useRef({ x: 0, y: 0, z: 0 });
  const magnetRef = useRef({ x: 0, y: 0, z: 0 });
  const headingRef = useRef(0);
  const locationRef = useRef({ latitude: 23.0225, longitude: 72.5714 });
  const webViewRef = useRef<WebView>(null);
  const pendingLocationRef = useRef<{
    latitude: number;
    longitude: number;
  } | null>(null);

  const sendToMap = (js: string) => {
    webViewRef.current?.injectJavaScript(js + "; true;");
  };

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === "granted") {
        const loc = await Location.getCurrentPositionAsync({});
        const newLoc = {
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
        };
        setLocation(newLoc);
        locationRef.current = newLoc;
        pendingLocationRef.current = newLoc;
      }
    })();

    Accelerometer.setUpdateInterval(100);
    const accelSub = Accelerometer.addListener((d) => {
      accelRef.current = d;
    });
    Gyroscope.setUpdateInterval(100);
    const gyroSub = Gyroscope.addListener((d) => {
      gyroRef.current = d;
    });
    Magnetometer.setUpdateInterval(100);
    const magnetSub = Magnetometer.addListener((d) => {
      magnetRef.current = d;
      let h = Math.atan2(d.y, d.x) * (180 / Math.PI);
      if (h < 0) h += 360;
      headingRef.current = h;
      setHeading(Math.round(h));
    });
    return () => {
      accelSub.remove();
      gyroSub.remove();
      magnetSub.remove();
    };
  }, []);

  const fetchRoute = async (destLat: number, destLng: number) => {
    try {
      setIsLoadingRoute(true);
      const { latitude: curLat, longitude: curLng } = locationRef.current;
      const url = `https://router.project-osrm.org/route/v1/walking/${curLng},${curLat};${destLng},${destLat}?overview=full&geometries=geojson&steps=true`;

      const res = await fetch(url);
      const data = await res.json();

      if (data.code === "Ok" && data.routes?.length > 0) {
        const route = data.routes[0];
        const coords = route.geometry.coordinates.map((c: number[]) => [
          c[1],
          c[0],
        ]);
        sendToMap(`window.setRoute(${JSON.stringify(coords)})`);

        const steps: any[] = route.legs[0].steps.map((s: any) => ({
          instruction: formatManeuver(
            s.maneuver.type,
            s.maneuver.modifier || "",
          ),
          distance: Math.round(s.distance),
          lat: s.maneuver.location[1],
          lng: s.maneuver.location[0],
        }));

        setRouteSteps(steps);
        if (steps.length > 0) setCurrentInstruction(steps[0].instruction);

        Alert.alert(
          "🗺️ Route Ready!",
          `${steps.length} turns • ${Math.round(route.distance)}m • ~${Math.round(route.duration / 60)} min`,
        );
      } else {
        throw new Error("No route found");
      }
    } catch {
      const { latitude: curLat, longitude: curLng } = locationRef.current;
      const coords = [
        [curLat, curLng],
        [destLat, destLng],
      ];
      sendToMap(`window.setRoute(${JSON.stringify(coords)})`);
      const dist = getDistance(curLat, curLng, destLat, destLng);
      setCurrentInstruction("⬆️ Head toward destination");
      Alert.alert(
        "📴 Offline Mode",
        `No internet — showing straight line.\nDistance: ${Math.round(dist)}m`,
      );
    } finally {
      setIsLoadingRoute(false);
    }
  };

  const updateInstruction = (curLat: number, curLng: number) => {
    for (let i = 0; i < routeSteps.length; i++) {
      const s = routeSteps[i];
      const d = getDistance(curLat, curLng, s.lat, s.lng);
      if (d < 20) {
        if (routeSteps[i + 1])
          setCurrentInstruction(routeSteps[i + 1].instruction);
        break;
      } else if (d < 150) {
        setCurrentInstruction(`In ${Math.round(d)}m: ${s.instruction}`);
        break;
      }
    }
  };

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (isTracking) {
      interval = setInterval(() => {
        const sd = [
          accelRef.current.x,
          accelRef.current.y,
          accelRef.current.z,
          gyroRef.current.x,
          gyroRef.current.y,
          gyroRef.current.z,
          magnetRef.current.x,
          magnetRef.current.y,
          magnetRef.current.z,
        ];
        const act = predict(sd);
        setActivity(act);
        const isStep = detectStep(sd);
        if (isStep) setStepCount(getStepCount());

        if (isStep && (act === "walking" || act === "running")) {
          const len = act === "running" ? STEP_RUN : STEP_WALK;
          const rad = headingRef.current * (Math.PI / 180);
          const newLat = locationRef.current.latitude + Math.cos(rad) * len;
          const newLng = locationRef.current.longitude + Math.sin(rad) * len;
          locationRef.current = { latitude: newLat, longitude: newLng };
          setLocation({ latitude: newLat, longitude: newLng });
          sendToMap(
            `window.updateLocation(${newLat},${newLng},'${getActivityColor(act)}')`,
          );

          if (destination) {
            const d = getDistance(
              newLat,
              newLng,
              destination.latitude,
              destination.longitude,
            );
            setDistance(Math.round(d));
            updateInstruction(newLat, newLng);
            if (d < 15) {
              Alert.alert("🎉 Arrived!", "You have reached your destination!");
              setDestination(null);
              setDistance(null);
              setCurrentInstruction("");
              setRouteSteps([]);
              sendToMap("window.clearRoute()");
            }
          }
        }
      }, 100);
    }
    return () => clearInterval(interval);
  }, [isTracking, destination, routeSteps]);

  const onWebViewMessage = async (event: any) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === "ready") {
        setMapReady(true);
        if (pendingLocationRef.current) {
          const { latitude, longitude } = pendingLocationRef.current;
          sendToMap(`window.moveToLocation(${latitude},${longitude})`);
        }
      } else if (msg.type === "mapTap") {
        const { lat, lng } = msg;
        setDestination({ latitude: lat, longitude: lng });
        setDistance(
          Math.round(
            getDistance(
              locationRef.current.latitude,
              locationRef.current.longitude,
              lat,
              lng,
            ),
          ),
        );
        sendToMap(`window.setDestination(${lat},${lng})`);
        await fetchRoute(lat, lng);
      }
    } catch {}
  };

  const activityColor = getActivityColor(activity);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#000" />

      <WebView
        ref={webViewRef}
        style={styles.map}
        source={{ html: getMapHTML(location.latitude, location.longitude) }}
        onMessage={onWebViewMessage}
        javaScriptEnabled
        domStorageEnabled
        originWhitelist={["*"]}
        mixedContentMode="always"
        cacheEnabled
        cacheMode="LOAD_CACHE_ELSE_NETWORK"
      />

      {!mapReady && (
        <View style={styles.mapLoading}>
          <ActivityIndicator size="large" color="#00ff88" />
          <Text style={styles.mapLoadingText}>Loading map...</Text>
          <Text style={styles.mapLoadingHint}>
            Map tiles need internet on first load
          </Text>
        </View>
      )}

      {currentInstruction !== "" && (
        <View style={styles.instructionBanner}>
          <Text style={styles.instructionText}>{currentInstruction}</Text>
          {distance !== null && (
            <Text style={styles.instructionSub}>
              {distance}m • {getDirection(heading)}
            </Text>
          )}
        </View>
      )}

      {isLoadingRoute && (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color="#00ff88" />
          <Text style={styles.loadingText}>Calculating route...</Text>
        </View>
      )}

      <View style={styles.panel}>
        <View style={[styles.activityRow, { borderColor: activityColor }]}>
          <Text style={styles.activityEmoji}>{getEmoji(activity)}</Text>
          <Text style={[styles.activityText, { color: activityColor }]}>
            {activity.toUpperCase()}
          </Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{isReady ? "✅ AI" : "⏳"}</Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          {[
            { icon: "👟", value: String(stepCount), label: "Steps" },
            { icon: "🧭", value: `${heading}°`, label: "Heading" },
            {
              icon: "📍",
              value: distance ? `${distance}m` : "--",
              label: "Distance",
            },
          ].map((s) => (
            <View key={s.label} style={styles.statCard}>
              <Text style={styles.statIcon}>{s.icon}</Text>
              <Text style={styles.statValue}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>

        {!destination ? (
          <Text style={styles.hint}>👆 Tap on map to set destination</Text>
        ) : (
          <TouchableOpacity
            style={styles.clearBtn}
            onPress={() => {
              setDestination(null);
              setDistance(null);
              setCurrentInstruction("");
              setRouteSteps([]);
              sendToMap("window.clearRoute()");
            }}
          >
            <Text style={styles.clearBtnText}>✕ Clear Route</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[
            styles.trackBtn,
            { backgroundColor: isTracking ? "#ff4444" : activityColor },
          ]}
          onPress={() => setIsTracking((v) => !v)}
        >
          <Text style={styles.trackBtnText}>
            {isTracking ? "⏹️  Stop Tracking" : "🗺️  Start Tracking"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  map: { flex: 1 },
  mapLoading: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#0a0a0a",
  },
  mapLoadingText: { color: "#fff", marginTop: 10, fontSize: 16 },
  mapLoadingHint: { color: "#555", marginTop: 6, fontSize: 12 },
  instructionBanner: {
    position: "absolute",
    top: 50,
    left: 12,
    right: 12,
    backgroundColor: "rgba(0,0,0,0.92)",
    borderRadius: 16,
    padding: 16,
    borderLeftWidth: 4,
    borderLeftColor: "#00ff88",
  },
  instructionText: { color: "#fff", fontSize: 18, fontWeight: "bold" },
  instructionSub: { color: "#888", fontSize: 13, marginTop: 4 },
  loadingBox: {
    position: "absolute",
    top: "40%",
    left: "25%",
    right: "25%",
    backgroundColor: "rgba(0,0,0,0.9)",
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
  },
  loadingText: { color: "#fff", marginTop: 10, fontSize: 13 },
  panel: {
    backgroundColor: "#0a0a0a",
    padding: 16,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderTopColor: "#1a1a1a",
  },
  activityRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#111",
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
  },
  activityEmoji: { fontSize: 24, marginRight: 10 },
  activityText: { fontSize: 20, fontWeight: "bold", flex: 1 },
  badge: {
    backgroundColor: "#00ff8820",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  badgeText: { color: "#fff", fontSize: 11 },
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
    gap: 8,
  },
  statCard: {
    flex: 1,
    backgroundColor: "#111",
    borderRadius: 14,
    padding: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#1a1a1a",
  },
  statIcon: { fontSize: 18, marginBottom: 4 },
  statValue: { fontSize: 18, fontWeight: "bold", color: "#fff" },
  statLabel: { fontSize: 11, color: "#555", marginTop: 2 },
  hint: { color: "#444", textAlign: "center", fontSize: 13, marginBottom: 10 },
  clearBtn: {
    backgroundColor: "#ff444420",
    borderRadius: 10,
    padding: 10,
    alignItems: "center",
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#ff4444",
  },
  clearBtnText: { color: "#ff4444", fontWeight: "bold" },
  trackBtn: { padding: 16, borderRadius: 16, alignItems: "center" },
  trackBtnText: { fontSize: 16, fontWeight: "bold", color: "#000" },
});
