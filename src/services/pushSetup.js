import { messaging, getToken, VAPID_KEY } from "../config/firebase";
import { registerDevice } from "./deviceService";

let permissionRequestPromise = null;

export function getOrCreateDeviceId() {
  let id = localStorage.getItem("tms_device_id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("tms_device_id", id);
  }
  return id;
}

/**
 * Prompts the browser for notification permission if it has not been decided yet.
 * Concurrent calls share the same in-flight permission request.
 */
export async function requestNotificationPermission() {
  if (typeof window === "undefined" || !("Notification" in window)) {
    console.warn("This browser does not support desktop notification");
    return null;
  }

  if (Notification.permission !== "default") {
    return Notification.permission;
  }

  if (!permissionRequestPromise) {
    permissionRequestPromise = Promise.resolve()
      .then(() => Notification.requestPermission())
      .catch((error) => {
        console.warn("Notification permission request failed:", error);
        return Notification.permission;
      })
      .finally(() => {
        permissionRequestPromise = null;
      });
  }

  return permissionRequestPromise;
}

export async function setupPushNotifications() {
  const permission = await requestNotificationPermission();
  if (permission !== "granted") {
    if (permission !== null) {
      console.warn("Notification permission denied");
    }
    return;
  }

  if (!messaging || !("serviceWorker" in navigator)) {
    return;
  }

  if (!localStorage.getItem("tms_token")) {
    return;
  }

  try {
    const swUrl = `/firebase-messaging-sw.js?apiKey=${import.meta.env.VITE_FIREBASE_API_KEY}&authDomain=${import.meta.env.VITE_FIREBASE_AUTH_DOMAIN}&projectId=${import.meta.env.VITE_FIREBASE_PROJECT_ID}&messagingSenderId=${import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID}&appId=${import.meta.env.VITE_FIREBASE_APP_ID}`;
    const registration = await navigator.serviceWorker.register(swUrl);

    const fcmToken = await getToken(messaging, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: registration,
    });

    if (fcmToken) {
      await registerDevice({
        deviceId: getOrCreateDeviceId(),
        fcmToken: fcmToken,
        platform: "web",
      });
      console.log("Device registered for push notifications successfully.");
    }
  } catch (error) {
    console.error("Error setting up push notifications:", error);
  }
}
