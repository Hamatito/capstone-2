import { initializeApp } from "firebase/app";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
} from "firebase/auth";
import { BleClient } from "@capacitor-community/bluetooth-le";

// FIREBASE
const firebaseConfig = {
  apiKey: "AIzaSyA6npYQQEHwJ_6PMAC90i401qj_rPXS8sQ",
  authDomain: "capstone-d3ce8.firebaseapp.com",
  projectId: "capstone-d3ce8",
  storageBucket: "capstone-d3ce8.firebasestorage.app",
  messagingSenderId: "91429468556",
  appId: "1:91429468556:web:de84146bd219ec9601fea9",
  measurementId: "G-N56LF9041G",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

// DOM ELEMENTS
const authSection = document.getElementById("authSection");
const appSection = document.getElementById("appSection");
const trackingSection = document.getElementById("trackingSection");
const authError = document.getElementById("authError");

const loginForm = document.getElementById("loginForm");
const loginEmail = document.getElementById("loginEmail");
const loginPassword = document.getElementById("loginPassword");

const signupForm = document.getElementById("signupForm");
const signupEmail = document.getElementById("signupEmail");
const signupPassword = document.getElementById("signupPassword");

const userEmailSpan = document.getElementById("userEmail");
const logoutBtn = document.getElementById("logoutBtn");
const connectBtn = document.getElementById("connectBtn");
const bluetoothHint = document.getElementById("bluetoothHint");
const bluetoothState = document.getElementById("bluetoothState");
const deviceName = document.getElementById("deviceName");
const liveMessage = document.getElementById("liveMessage");
const liveGps = document.getElementById("liveGps");

const armButton = document.getElementById("armButton");
const trackingBtn = document.getElementById("trackingBtn");
const backBtn = document.getElementById("backBtn");

const statusText = document.getElementById("statusText");
const statusDetail = document.getElementById("statusDetail");
const statusIndicator = document.getElementById("statusIndicator");

// BLE UUIDs (must match ESP32)
const SERVICE_UUID = 'f2d7c8b0-6c4f-4d46-9a8d-6b4b9d2e1111';
const CHAR_CMD_UUID = 'f2d7c8b0-6c4f-4d46-9a8d-6b4b9d2e2222';
const CHAR_STATUS_UUID = 'f2d7c8b0-6c4f-4d46-9a8d-6b4b9d2e3333';
const CHAR_GPS_UUID = 'f2d7c8b0-6c4f-4d46-9a8d-6b4b9d2e4444';

let bleDevice = null;
let bleServer = null;
let cmdChar = null;
let statusChar = null;
let gpsChar = null;
let deviceNamePrefix = 'BikeLock';
let isArmed = false;
let bleConnected = false;
const textDecoder = new TextDecoder();
const textEncoder = new TextEncoder();

// True when running inside the Capacitor native app on iOS/Android
const isNative = !!(window.Capacitor?.isNativePlatform?.());
// Holds the device ID used by the native BLE path
let nativeDeviceId = null;

if (!isNative && !navigator.bluetooth) {
  bluetoothHint.textContent = "Web Bluetooth requires Chrome or Edge running on localhost or HTTPS.";
  connectBtn.disabled = true;
}

// --- Pairing Modal ---
function showPairingModal() {
  if (!isNative && !navigator.bluetooth) {
    showError("This browser does not support Web Bluetooth. Use Chrome or Edge on localhost.");
    return;
  }

  const existingModal = document.getElementById('pairingModal');
  if (existingModal) {
    return;
  }

  let modal = document.createElement('div');
  modal.id = 'pairingModal';
  modal.innerHTML = `
    <div class="modal-bg" style="position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(0,0,0,0.4);"></div>
    <div class="modal-content" style="position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:#fff;padding:2rem 2.5rem;border-radius:12px;box-shadow:0 2px 16px #0002;z-index:1001;min-width:300px;">
      <h2 style="margin-top:0">Pair with your Bike Lock</h2>
      <form id="pairForm">
        <label>ESP32 device name or prefix:<br>
          <input type="text" id="lockCodeInput" required maxlength="32" autocomplete="off" value="${deviceNamePrefix}" style="margin-top:0.5em;width:100%;padding:0.5em;" />
        </label>
        <button type="submit" class="btn primary" style="margin-top:1em;width:100%;">Connect</button>
        <p id="pairError" class="error" style="color:#c00;margin:0.5em 0 0 0;"></p>
      </form>
    </div>
  `;
  document.body.appendChild(modal);
  document.getElementById('pairForm').onsubmit = async (e) => {
    e.preventDefault();
    deviceNamePrefix = document.getElementById('lockCodeInput').value.trim();
    if (!deviceNamePrefix) {
      document.getElementById('pairError').textContent = 'Please enter the ESP32 Bluetooth name.';
      return;
    }
    try {
      await connectToLock();
      document.body.removeChild(modal);
    } catch (err) {
      document.getElementById('pairError').textContent = 'Connection failed: ' + (err.message || err);
    }
  };
}

// --- BLE Logic ---
async function connectToLock() {
  if (isNative) {
    await connectNative();
  } else {
    await connectBrowser();
  }
}

// --- Native BLE (Capacitor / iOS CoreBluetooth) ---
async function connectNative() {
  setBluetoothState('Scanning for device...');
  await BleClient.initialize();

  const device = await BleClient.requestDevice({
    namePrefix: deviceNamePrefix || undefined,
    services: [SERVICE_UUID],
  });

  nativeDeviceId = device.deviceId;
  await BleClient.connect(nativeDeviceId, () => onDisconnected());

  await BleClient.startNotifications(
    nativeDeviceId,
    SERVICE_UUID,
    CHAR_STATUS_UUID,
    (value) => handleStatusPayload(textDecoder.decode(value).trim()),
  );

  await BleClient.startNotifications(
    nativeDeviceId,
    SERVICE_UUID,
    CHAR_GPS_UUID,
    (value) => handleGpsPayload(textDecoder.decode(value).trim()),
  );

  // Read initial characteristic values
  try {
    const statusVal = await BleClient.read(nativeDeviceId, SERVICE_UUID, CHAR_STATUS_UUID);
    handleStatusPayload(textDecoder.decode(statusVal).trim());
  } catch (_) {}
  try {
    const gpsVal = await BleClient.read(nativeDeviceId, SERVICE_UUID, CHAR_GPS_UUID);
    handleGpsPayload(textDecoder.decode(gpsVal).trim());
  } catch (_) {}

  bleConnected = true;
  deviceName.textContent = device.name || 'BikeLock';
  setBluetoothState('Connected');
  connectBtn.textContent = 'Disconnect';
  bluetoothHint.textContent = 'Live updates will appear here as the ESP32 sends Bluetooth notifications.';
  updateStatus('Connected to lock.');
  armButton.disabled = false;
}

// --- Browser BLE (Web Bluetooth API, Chrome/Edge desktop) ---
async function connectBrowser() {
  const options = deviceNamePrefix
    ? {
        filters: [{ namePrefix: deviceNamePrefix }],
        optionalServices: [SERVICE_UUID],
      }
    : {
        acceptAllDevices: true,
        optionalServices: [SERVICE_UUID],
      };

  setBluetoothState('Scanning for device...');
  bleDevice = await navigator.bluetooth.requestDevice(options);
  bleDevice.addEventListener('gattserverdisconnected', onDisconnected);
  bleServer = await bleDevice.gatt.connect();
  const service = await bleServer.getPrimaryService(SERVICE_UUID);
  cmdChar = await service.getCharacteristic(CHAR_CMD_UUID);
  statusChar = await service.getCharacteristic(CHAR_STATUS_UUID);
  gpsChar = await service.getCharacteristic(CHAR_GPS_UUID);
  await statusChar.startNotifications();
  statusChar.addEventListener('characteristicvaluechanged', handleStatusUpdate);
  // GPS notifications
  if (gpsChar) {
    await gpsChar.startNotifications();
    gpsChar.addEventListener('characteristicvaluechanged', handleGpsUpdate);
  }

  await syncInitialCharacteristicValue(statusChar, handleStatusPayload);
  await syncInitialCharacteristicValue(gpsChar, handleGpsPayload);

  bleConnected = true;
  deviceName.textContent = bleDevice.name || 'Unnamed ESP32';
  setBluetoothState('Connected');
  connectBtn.textContent = 'Disconnect';
  bluetoothHint.textContent = 'Live updates will appear here as the ESP32 sends Bluetooth notifications.';
  updateStatus('Connected to lock.');
  armButton.disabled = false;
}

function onDisconnected() {
  bleConnected = false;
  bleServer = null;
  cmdChar = null;
  statusChar = null;
  gpsChar = null;
  nativeDeviceId = null;
  deviceName.textContent = 'None';
  setBluetoothState('Disconnected');
  connectBtn.textContent = 'Connect Bike';
  bluetoothHint.textContent = 'Reconnect to resume live Bluetooth telemetry from the ESP32.';
  updateStatus('Disconnected from lock.');
  armButton.disabled = true;
}

function handleStatusUpdate(event) {
  handleStatusPayload(decodeValue(event.target.value));
}

function updateStatus(msg) {
  statusText.textContent = msg;
}

function setBluetoothState(message) {
  bluetoothState.textContent = message;
}

function decodeValue(value) {
  return textDecoder.decode(value).trim();
}

async function syncInitialCharacteristicValue(characteristic, handler) {
  if (!characteristic) {
    return;
  }

  try {
    const value = await characteristic.readValue();
    const decoded = decodeValue(value);
    if (decoded) {
      handler(decoded);
    }
  } catch (error) {
    console.warn('Initial characteristic read failed', error);
  }
}

function parseJsonPayload(rawValue) {
  try {
    return JSON.parse(rawValue);
  } catch {
    return null;
  }
}

function handleStatusPayload(rawValue) {
  const value = rawValue.trim();
  const json = parseJsonPayload(value);
  const normalizedValue = value.toUpperCase();

  liveMessage.textContent = value || 'Empty status packet';

  if (json && typeof json.armed === 'boolean') {
    isArmed = json.armed;
  } else if (normalizedValue.includes('DISARMED')) {
    isArmed = false;
  } else if (normalizedValue.includes('ARMED')) {
    isArmed = true;
  }

  renderArmState();

  if (json?.alarm === true || normalizedValue.includes('ALARM_ON')) {
    statusDetail.textContent = 'Alarm is sounding!';
  } else if (json?.alarm === false || normalizedValue.includes('ALARM_OFF')) {
    statusDetail.textContent = 'Alarm is off.';
  }

  if (json?.message) {
    updateStatus(json.message);
  }
}

async function sendCommand(cmd) {
  if (isNative) {
    if (!nativeDeviceId || !bleConnected) return;
    const bytes = textEncoder.encode(cmd);
    await BleClient.write(nativeDeviceId, SERVICE_UUID, CHAR_CMD_UUID, new DataView(bytes.buffer));
  } else {
    if (!cmdChar) return;
    await cmdChar.writeValue(textEncoder.encode(cmd));
  }
}

// ARM / DISARM
function renderArmState() {
  if (isArmed) {
    armButton.classList.remove("disarmed");
    armButton.classList.add("armed");
    armButton.innerHTML =
      '<span class="label-main">DISARM</span><span class="label-sub">Tap to turn off alarm</span>';

    statusText.innerHTML = 'Bike is currently <strong>ARMED</strong>.';
    statusDetail.textContent = "Motion sensor active. Alarm ready.";
    statusIndicator.classList.add("armed");
  } else {
    armButton.classList.remove("armed");
    armButton.classList.add("disarmed");
    armButton.innerHTML =
      '<span class="label-main">ARM BIKE</span><span class="label-sub">Tap to enable alarm</span>';

    statusText.innerHTML = 'Bike is currently <strong>disarmed</strong>.';
    statusDetail.textContent = "Motion sensor is off.";
    statusIndicator.classList.remove("armed");
  }
}


// ARM/DISARM button BLE logic
armButton.addEventListener("click", async () => {
  if (!bleConnected) return;
  try {
    await sendCommand(isArmed ? 'DISARM' : 'ARM');
  } catch (e) {
    updateStatus('Failed to send command.');
  }
});

// Initial state
renderArmState();
armButton.disabled = true;

connectBtn.addEventListener('click', async () => {
  clearError();

  if (bleConnected) {
    if (isNative) {
      if (nativeDeviceId) {
        try { await BleClient.disconnect(nativeDeviceId); } catch (_) {}
      }
    } else {
      if (bleDevice?.gatt?.connected) {
        bleDevice.gatt.disconnect();
      }
    }
    return;
  }

  try {
    showPairingModal();
  } catch (error) {
    console.error(error);
    showError(error.message || 'Bluetooth pairing failed');
  }
});

// tracking navigation
trackingBtn.addEventListener("click", () => {
  appSection.classList.add("hidden");
  trackingSection.classList.remove("hidden");
  initMap();
  setTimeout(() => map.invalidateSize(), 0);
});

backBtn.addEventListener("click", () => {
  trackingSection.classList.add("hidden");
  appSection.classList.remove("hidden");
});

// leaflet map, and live GPS
let map;
let marker;
let currentLat = 43.2557;
let currentLng = -79.8711;

function initMap() {
  if (map) return;

  map = L.map("map").setView([currentLat, currentLng], 16);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "© OpenStreetMap contributors",
  }).addTo(map);

  // place marker on map with coords
  marker = L.marker([currentLat, currentLng]).addTo(map);
}

// Handle GPS BLE notifications
function handleGpsUpdate(event) {
  handleGpsPayload(decodeValue(event.target.value));
}

function handleGpsPayload(rawValue) {
  const value = rawValue.trim();
  const json = parseJsonPayload(value);

  let lat;
  let lon;

  if (json && typeof json.lat === 'number' && typeof json.lon === 'number') {
    lat = json.lat;
    lon = json.lon;
  } else {
    const labeledMatch = value.match(/LAT:([\d.-]+),LON:([\d.-]+)/i);
    const csvMatch = value.match(/^([\d.-]+),\s*([\d.-]+)$/);

    if (labeledMatch) {
      lat = parseFloat(labeledMatch[1]);
      lon = parseFloat(labeledMatch[2]);
    } else if (csvMatch) {
      lat = parseFloat(csvMatch[1]);
      lon = parseFloat(csvMatch[2]);
    }
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return;
  }

  liveGps.textContent = `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
  updateMapLocation(lat, lon);
}

function updateMapLocation(lat, lon) {
  currentLat = lat;
  currentLng = lon;
  if (!map) return;
  marker.setLatLng([currentLat, currentLng]);
  map.panTo([currentLat, currentLng], { animate: true });
}

// ERRORS
function showError(message) {
  if (!authError) return;
  authError.textContent = message;
}

function clearError() {
  if (!authError) return;
  authError.textContent = "";
}

// SIGNUP
signupForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearError();

  try {
    const email = signupEmail.value.trim();
    const password = signupPassword.value;

    await createUserWithEmailAndPassword(auth, email, password);
    signupForm.reset();
  } catch (err) {
    console.error(err);
    showError(err.message || "Sign up failed");
  }
});

// LOGIN
loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearError();

  try {
    const email = loginEmail.value.trim();
    const password = loginPassword.value;

    await signInWithEmailAndPassword(auth, email, password);
    loginForm.reset();
  } catch (err) {
    console.error(err);
    showError(err.message || "Login failed");
  }
});

// LOGOUT

logoutBtn.addEventListener("click", async () => {
  try {
    await signOut(auth);
    if (isNative) {
      if (nativeDeviceId) {
        try { await BleClient.disconnect(nativeDeviceId); } catch (_) {}
      }
    } else {
      if (bleDevice && bleDevice.gatt.connected) {
        bleDevice.gatt.disconnect();
      }
    }
  } catch (err) {
    console.error(err);
    showError("Error logging out");
  }
});

// AUTH STATE

onAuthStateChanged(auth, (user) => {
  if (user) {
    authSection.classList.add("hidden");
    appSection.classList.remove("hidden");
    trackingSection.classList.add("hidden");
    userEmailSpan.textContent = user.email || "User";
    clearError();
    setBluetoothState('Ready to connect');
    bluetoothHint.textContent = 'Use Connect Bike to pair with the ESP32 named BikeLock and receive live Bluetooth notifications.';
  } else {
    appSection.classList.add("hidden");
    trackingSection.classList.add("hidden");
    authSection.classList.remove("hidden");
    userEmailSpan.textContent = "";
    isArmed = false;
    renderArmState();
    setBluetoothState('Not connected');
    deviceName.textContent = 'None';
    liveMessage.textContent = 'Waiting for data...';
    liveGps.textContent = 'No GPS update yet.';
    connectBtn.textContent = 'Connect Bike';
    // Remove modal if present
    const modal = document.getElementById('pairingModal');
    if (modal) document.body.removeChild(modal);
  }
});
