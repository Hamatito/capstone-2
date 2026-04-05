1. git clone https://github.com/DaniBoi2/capstone.git
cd capstone

2. npm install

3. Create a Firebase Project

Go to https://console.firebase.google.com
Click Add project
Choose a project name (e.g., bike-anti-theft)
Finish project creation

4. Enable Firebase Authentication

In the Firebase Console, go to Build → Authentication
Click Get started
Under Sign-in providers, enable:
Email / Password
Save changes

5. Register a Web App & Get API Keys

In the Firebase Console, go to Project Settings
Under Your apps, click the Web (</>) icon
Register the app (nickname can be anything)
Copy the Firebase configuration object (API keys)

6. Configure Firebase Locally 

In the project root, copy the example config file:
cp firebaseConfig.example.js firebaseConfig.js

Open firebaseConfig.js and paste your Firebase credentials:
export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID",
  measurementId: "YOUR_MEASUREMENT_ID"
};

7. Run the Application Locally

Because this project uses ES modules, it must be run using an HTTP server.
Option A: npm start

Run:
npm start

Then open:
http://127.0.0.1:5500

Option B: Five Server or Live Server (VS Code)
Open the project folder in VS Code
Right-click index.html
Select Open with Five Server or Open with Live Server

8. Connect an ESP32 over Web Bluetooth

Requirements:
- Use Chrome or Edge. Web Bluetooth is not supported in every browser.
- Run the app on localhost or HTTPS. Opening index.html directly from disk will not work for Bluetooth.
- The ESP32 must expose the same BLE UUIDs used by the frontend in app.js:
  - Service: f2d7c8b0-6c4f-4d46-9a8d-6b4b9d2e1111
  - Command characteristic: f2d7c8b0-6c4f-4d46-9a8d-6b4b9d2e2222
  - Status characteristic: f2d7c8b0-6c4f-4d46-9a8d-6b4b9d2e3333
  - GPS characteristic: f2d7c8b0-6c4f-4d46-9a8d-6b4b9d2e4444

Frontend flow:
- Sign in.
- Click Connect Bike.
- Enter the ESP32 Bluetooth name or prefix. With the current firmware, use BikeLock.
- Select the ESP32 in the browser Bluetooth picker.

This firmware/frontend pairing is already compatible:
- The advertised device name is BikeLock.
- The service and characteristic UUIDs match the frontend.
- The frontend command strings match the firmware: ARM, DISARM, BUZZON, BUZZOFF, TAMPER, PING.
- The firmware status notifications match the frontend: ARMED, DISARMED, ALARM_ON, ALARM_OFF, TAMPER, PHONE_CONNECTED, PHONE_DISCONNECTED.
- The firmware GPS notification format LAT:<lat>,LON:<lon> is accepted by the frontend as-is.

Accepted live payload formats:
- Status text: ARMED, DISARMED, ALARM_ON, ALARM_OFF
- Status JSON: {"armed":true,"alarm":false,"message":"Bike armed"}
- GPS text: LAT:43.2557,LON:-79.8711
- GPS CSV: 43.2557,-79.8711
- GPS JSON: {"lat":43.2557,"lon":-79.8711}

9. Verify the Application

Create a new account using the Sign Up section
Log in using the Login section
After login, the Arm/Disarm interface should appear
Connect to the ESP32 and confirm the Bluetooth Link panel updates in real time
If login does nothing, check the browser console and confirm the app is running via http://

current TODO list
1. UI signup/login page - DONE
2. Firebase setup for unique user signup/login - DONE
3. UI page for google maps for tracking bike
4. Notification setup for arming/disarming, bike being moved etc.
5. Actually arm/disarm bike with microcontroller
6. Firebase Realtime Database 
