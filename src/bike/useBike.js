import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { BleClient } from "@capacitor-community/bluetooth-le";
import { parseFTMS } from "../ride/ride.js";

const SERVICE = "00001826-0000-1000-8000-00805f9b34fb";
const DATA = "00002ad2-0000-1000-8000-00805f9b34fb";
export function useBike() {
  const [status, setStatus] = useState("disconnected");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [data, setData] = useState({});
  const [devices, setDevices] = useState([]);
  const connection = useRef(null),
    timeout = useRef(null),
    generation = useRef(0);
  function lost() {
    generation.current++;
    setStatus("disconnected");
    setData({});
    setName("");
    connection.current = null;
  }
  function notification(value, token) {
    if (generation.current !== token) return;
    try {
      const parsed = parseFTMS(value.target ? value.target.value : value);
      const now = Date.now();
      setData((previous) => ({
        ...previous,
        ...parsed,
        ...(parsed.heartRate !== undefined ? { heartRateAt: now } : {}),
        receivedAt: now,
        ...(parsed.speed !== undefined ? { speedAt: now } : {}),
      }));
    } catch {
      setError(
        "The bike sent an incomplete reading. Waiting for the next packet."
      );
    }
  }
  async function stopScan() {
    clearTimeout(timeout.current);
    if (Capacitor.isNativePlatform())
      await BleClient.stopLEScan().catch(() => {});
    setStatus((s) => (s === "scanning" ? "disconnected" : s));
  }
  async function connectNative(device) {
    await stopScan();
    setStatus("connecting");
    setError("");
    setData({});
    const token = ++generation.current;
    try {
      await BleClient.connect(device.deviceId, lost);
      connection.current = device.deviceId;
      await BleClient.startNotifications(
        device.deviceId,
        SERVICE,
        DATA,
        (value) => notification(value, token)
      );
      setName(device.name || "FTMS bike");
      setStatus("connected");
    } catch (e) {
      await BleClient.disconnect(device.deviceId).catch(() => {});
      lost();
      setError(
        e.message ||
          "Could not connect. Close other apps using your bike and try again."
      );
    }
  }
  async function connect() {
    setError("");
    setData({});
    setDevices([]);
    if (Capacitor.isNativePlatform()) {
      try {
        await BleClient.initialize({ androidNeverForLocation: true });
        setStatus("scanning");
        await BleClient.requestLEScan({ services: [SERVICE] }, (result) =>
          setDevices((previous) =>
            previous.some((d) => d.deviceId === result.device.deviceId)
              ? previous
              : [...previous, result.device]
          )
        );
        timeout.current = setTimeout(stopScan, 15000);
      } catch (e) {
        setError(e.message);
        setStatus("disconnected");
      }
      return;
    }
    if (!navigator.bluetooth) {
      setError(
        "Bluetooth is unavailable here. Use the Android app or a browser with Web Bluetooth."
      );
      return;
    }
    setStatus("connecting");
    const token = ++generation.current;
    let device;
    try {
      device = await navigator.bluetooth.requestDevice({
        filters: [{ services: [SERVICE] }],
      });
      device.addEventListener("gattserverdisconnected", lost, { once: true });
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(SERVICE);
      const characteristic = await service.getCharacteristic(DATA);
      characteristic.addEventListener("characteristicvaluechanged", (value) =>
        notification(value, token)
      );
      await characteristic.startNotifications();
      connection.current = device;
      setName(device.name || "FTMS bike");
      setStatus("connected");
    } catch (e) {
      device?.gatt?.disconnect();
      lost();
      setError(
        e.name === "NotFoundError"
          ? "No bike selected. You can try connecting again."
          : e.message
      );
    }
  }
  async function disconnect() {
    const device = connection.current;
    await stopScan();
    if (typeof device === "string")
      await BleClient.disconnect(device).catch(() => {});
    else device?.gatt?.disconnect();
    lost();
  }
  useEffect(
    () => () => {
      clearTimeout(timeout.current);
    },
    []
  );
  return {
    status,
    name,
    data,
    error,
    devices,
    connect,
    connectNative,
    disconnect,
    stopScan,
  };
}
