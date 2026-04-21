// =========================================================
//  SMART SAFETY ALERT SYSTEM — script.js
//  Vanilla JS only. No frameworks. No libraries.
// =========================================================

// ── CONSTANTS ─────────────────────────────────────────
const SECRET_CODE      = "1234";
const COUNTDOWN_SECS   = 10;
const CIRCUMFERENCE    = 2 * Math.PI * 32;   // SVG ring radius = 32

// ── SMS API CONFIG (Fast2SMS) ──────────────────────────
// Replace FAST2SMS_API_KEY with your actual key from fast2sms.com
// Replace TWILIO_* values if switching to Twilio
const SMS_CONFIG = {
  provider:        "fast2sms",         // "fast2sms" or "twilio"
  fast2sms: {
    apiKey:        "YOUR_FAST2SMS_API_KEY_HERE",
    url:           "https://www.fast2sms.com/dev/bulkV2",
  },
  twilio: {
    accountSid:    "YOUR_TWILIO_ACCOUNT_SID",
    authToken:     "YOUR_TWILIO_AUTH_TOKEN",
    fromNumber:    "+1XXXXXXXXXX",
    url:           "https://api.twilio.com/2010-04-01/Accounts/YOUR_TWILIO_ACCOUNT_SID/Messages.json",
  },
};

// ── GRAB ALL DOM ELEMENTS ──────────────────────────────

// Screens
const screens = {
  home:       document.getElementById("screen-home"),
  monitoring: document.getElementById("screen-monitoring"),
  alert:      document.getElementById("screen-alert"),
  secret:     document.getElementById("screen-secret"),
};

// Home buttons
const btnMonitor  = document.getElementById("btn-monitor");
const btnSimulate = document.getElementById("btn-simulate");
const btnSecret   = document.getElementById("btn-secret");
const btnSOS      = document.getElementById("btn-sos");           // NEW

// Emergency contact (NEW)
const ecInput        = document.getElementById("ec-input");
const btnSaveContact = document.getElementById("btn-save-contact");
const ecSavedDisplay = document.getElementById("ec-saved-display");
const ecSavedNum     = document.getElementById("ec-saved-num");
const btnClearContact = document.getElementById("btn-clear-contact");

// Monitoring screen
const liveTimeEl      = document.getElementById("live-time");
const btnCheckin      = document.getElementById("btn-checkin");
const backFromMonitor = document.getElementById("back-from-monitor");

// Alert screen
const backFromAlert    = document.getElementById("back-from-alert");
const locStatusRow     = document.getElementById("loc-status-row");
const locStatusText    = document.getElementById("loc-status-text");
const locLatRow        = document.getElementById("loc-lat-row");
const locLngRow        = document.getElementById("loc-lng-row");
const locAccRow        = document.getElementById("loc-acc-row");
const locMapsRow       = document.getElementById("loc-maps-row");   // NEW
const locMapsLink      = document.getElementById("loc-maps-link");  // NEW
const locLatEl         = document.getElementById("loc-lat");
const locLngEl         = document.getElementById("loc-lng");
const locAccEl         = document.getElementById("loc-acc");
const alertSuccessPill = document.getElementById("alert-success-pill");
const alertErrorPill   = document.getElementById("alert-error-pill");
const sosSentPill      = document.getElementById("sos-sent-pill");  // NEW
const smsStatusEl      = document.getElementById("sms-status");     // NEW

// Secret keypad
const backFromSecret  = document.getElementById("back-from-secret");
const kpDots          = document.querySelectorAll(".kd");
const kpDisplay       = document.getElementById("kp-display");
const kpHint          = document.getElementById("kp-hint");
const kpClear         = document.getElementById("kp-clear");
const kpOk            = document.getElementById("kp-ok");
const keypadGrid      = document.getElementById("keypad-grid");

// Modal popup
const modalOverlay    = document.getElementById("modal-overlay");
const modalNormal     = document.getElementById("modal-normal");
const modalEscalate   = document.getElementById("modal-escalate");
const btnYes          = document.getElementById("btn-yes");
const btnNo           = document.getElementById("btn-no");
const cdRing          = document.getElementById("cd-ring");
const cdNum           = document.getElementById("cd-num");
const modalHint       = document.getElementById("modal-hint");

// ── STATE ──────────────────────────────────────────────
let currentScreen    = "home";
let clockInterval    = null;
let countdownTimer   = null;
let countdownSeconds = COUNTDOWN_SECS;
let keypadInput      = "";
let isSosTrigger     = false;   // tracks if alert came from SOS button


// =========================================================
//  EMERGENCY CONTACT — localStorage save/load (NEW)
// =========================================================

/**
 * loadSavedContact
 * Reads the emergency number from localStorage and
 * updates the UI if one exists.
 */
function loadSavedContact() {
  const saved = localStorage.getItem("emergencyContact");
  if (saved) {
    ecSavedNum.textContent = saved;
    ecSavedDisplay.classList.remove("hidden");
    ecInput.value = saved;
  }
}

/**
 * saveContact
 * Validates and saves the phone number entered in the input.
 */
function saveContact() {
  const num = ecInput.value.trim();

  // Basic validation: must have at least 7 digits
  const digitsOnly = num.replace(/\D/g, "");
  if (digitsOnly.length < 7) {
    ecInput.style.borderColor = "var(--red)";
    ecInput.placeholder = "Enter a valid number";
    setTimeout(() => {
      ecInput.style.borderColor = "";
      ecInput.placeholder = "Enter phone number";
    }, 1800);
    return;
  }

  localStorage.setItem("emergencyContact", num);
  ecSavedNum.textContent = num;
  ecSavedDisplay.classList.remove("hidden");

  // Visual feedback on save button
  btnSaveContact.textContent = "Saved ✓";
  btnSaveContact.style.background = "var(--green)";
  btnSaveContact.style.color = "#041a0d";
  setTimeout(() => {
    btnSaveContact.textContent = "Save";
    btnSaveContact.style.background = "";
    btnSaveContact.style.color = "";
  }, 1500);
}

/**
 * clearContact
 * Removes the saved emergency number.
 */
function clearContact() {
  localStorage.removeItem("emergencyContact");
  ecSavedDisplay.classList.add("hidden");
  ecSavedNum.textContent = "—";
  ecInput.value = "";
}

// Wire up contact buttons
btnSaveContact.addEventListener("click",  saveContact);
btnClearContact.addEventListener("click", clearContact);

// Allow saving with Enter key in the input
ecInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") saveContact();
});

// Load on startup
loadSavedContact();


// =========================================================
//  GEOLOCATION — get live position (NEW / updated)
// =========================================================

/**
 * getLocation
 * Returns a Promise that resolves with { lat, lng, acc }
 * or rejects with an error message string.
 */
function getLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject("Geolocation not supported by this browser.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          acc: Math.round(position.coords.accuracy),
        });
      },
      (error) => {
        let msg = "Location unavailable.";
        if (error.code === error.PERMISSION_DENIED)    msg = "Location permission denied.";
        if (error.code === error.POSITION_UNAVAILABLE) msg = "Location signal unavailable.";
        if (error.code === error.TIMEOUT)              msg = "Location request timed out.";
        reject(msg);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  });
}

/**
 * buildMapsLink
 * Converts lat/lng into a Google Maps URL.
 */
function buildMapsLink(lat, lng) {
  return `https://www.google.com/maps?q=${lat},${lng}`;
}


// =========================================================
//  SMS API — send emergency alert (NEW)
// =========================================================

/**
 * sendSMS
 * Sends an SMS to the saved emergency contact using the
 * configured provider. Replace the API key before deploying.
 *
 * @param {string} toNumber   - recipient phone number
 * @param {string} mapsLink   - Google Maps URL for the location
 */
async function sendSMS(toNumber, mapsLink) {
  const message = `Emergency! I need help. My location: ${mapsLink}`;

  if (SMS_CONFIG.provider === "fast2sms") {
    return sendViaFast2SMS(toNumber, message);
  } else if (SMS_CONFIG.provider === "twilio") {
    return sendViaTwilio(toNumber, message);
  }
}

/**
 * sendViaFast2SMS
 * Uses Fast2SMS Bulk V2 API (Indian numbers).
 * Docs: https://docs.fast2sms.com
 */
async function sendViaFast2SMS(toNumber, message) {
  const { apiKey, url } = SMS_CONFIG.fast2sms;

  const response = await fetch(url, {
    method:  "POST",
    headers: {
      "authorization": apiKey,
      "Content-Type":  "application/json",
    },
    body: JSON.stringify({
      route:   "q",           // transactional / quick route
      message: message,
      language: "english",
      flash:    0,
      numbers:  toNumber,
    }),
  });

  const data = await response.json();

  // Fast2SMS returns { return: true } on success
  if (!data.return) {
    throw new Error(data.message || "Fast2SMS send failed.");
  }

  return data;
}

/**
 * sendViaTwilio
 * Uses Twilio Messages API.
 * Docs: https://www.twilio.com/docs/sms/api
 */
async function sendViaTwilio(toNumber, message) {
  const { accountSid, authToken, fromNumber, url } = SMS_CONFIG.twilio;

  const body = new URLSearchParams({
    To:   toNumber,
    From: fromNumber,
    Body: message,
  });

  const response = await fetch(url, {
    method:  "POST",
    headers: {
      "Authorization": "Basic " + btoa(`${accountSid}:${authToken}`),
      "Content-Type":  "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  const data = await response.json();

  // Twilio returns a sid field on success
  if (!data.sid) {
    throw new Error(data.message || "Twilio send failed.");
  }

  return data;
}

/**
 * showSmsStatus
 * Helper to update the SMS status element on the alert screen.
 */
function showSmsStatus(type, text) {
  smsStatusEl.className = `sms-status ${type}`;
  smsStatusEl.textContent = text;
  smsStatusEl.classList.remove("hidden");
}


// =========================================================
//  SOS BUTTON — home screen (NEW)
// =========================================================

btnSOS.addEventListener("click", async () => {
  const savedNumber = localStorage.getItem("emergencyContact");

  if (!savedNumber) {
    // Shake the contact section to prompt user to add a number
    const ecSection = document.querySelector(".ec-section");
    ecSection.style.borderColor = "var(--red)";
    ecSection.style.boxShadow   = "0 0 0 3px rgba(255,61,90,0.2)";
    ecInput.focus();
    setTimeout(() => {
      ecSection.style.borderColor = "";
      ecSection.style.boxShadow   = "";
    }, 1800);

    // Still allow going to alert screen for demo
  }

  isSosTrigger = true;
  showScreen("alert");
});


// =========================================================
//  NAVIGATION — show one screen, hide all others
// =========================================================
function showScreen(name) {
  Object.values(screens).forEach(s => s.classList.remove("active"));
  screens[name].classList.add("active");
  currentScreen = name;

  if (name === "monitoring") startClock();
  else                       stopClock();

  if (name === "alert") startAlertScreen();
  else                  isSosTrigger = false;  // reset flag when leaving alert

  if (name === "secret") resetKeypad();
}


// =========================================================
//  HOME — button listeners
// =========================================================

btnMonitor.addEventListener("click", () => {
  showScreen("monitoring");
});

btnSimulate.addEventListener("click", () => {
  showScreen("monitoring");
  openEmergencyPopup();
});

btnSecret.addEventListener("click", () => {
  showScreen("secret");
});


// =========================================================
//  MONITORING SCREEN
// =========================================================

function startClock() {
  updateClock();
  clockInterval = setInterval(updateClock, 1000);
}

function stopClock() {
  clearInterval(clockInterval);
  clockInterval = null;
}

function updateClock() {
  const now = new Date();
  const hh  = String(now.getHours()).padStart(2, "0");
  const mm  = String(now.getMinutes()).padStart(2, "0");
  const ss  = String(now.getSeconds()).padStart(2, "0");
  liveTimeEl.textContent = `${hh}:${mm}:${ss}`;
}

btnCheckin.addEventListener("click", () => {
  openEmergencyPopup();
});

backFromMonitor.addEventListener("click", () => {
  showScreen("home");
});


// =========================================================
//  EMERGENCY POPUP
// =========================================================

function openEmergencyPopup() {
  modalNormal.classList.remove("hidden");
  modalEscalate.classList.add("hidden");

  countdownSeconds = COUNTDOWN_SECS;
  updateCountdownUI(COUNTDOWN_SECS);

  modalOverlay.classList.remove("hidden");
  startCountdown();
}

function closePopup() {
  modalOverlay.classList.add("hidden");
  clearInterval(countdownTimer);
  countdownTimer = null;
}

function startCountdown() {
  clearInterval(countdownTimer);

  countdownTimer = setInterval(() => {
    countdownSeconds--;

    if (countdownSeconds <= 0) {
      clearInterval(countdownTimer);
      countdownTimer = null;
      handleNoResponse();
    } else {
      updateCountdownUI(countdownSeconds);
    }
  }, 1000);
}

function updateCountdownUI(seconds) {
  cdNum.textContent = seconds;
  modalHint.textContent = `Auto-alerting in ${seconds} second${seconds !== 1 ? "s" : ""}...`;

  const fraction = seconds / COUNTDOWN_SECS;
  const offset   = CIRCUMFERENCE * (1 - fraction);
  cdRing.style.strokeDashoffset = offset;

  if (seconds <= 3) {
    cdRing.style.stroke  = "var(--red)";
    cdRing.style.filter  = "drop-shadow(0 0 5px var(--red-glow))";
  } else {
    cdRing.style.stroke  = "var(--amber)";
    cdRing.style.filter  = "drop-shadow(0 0 5px var(--amber-glow))";
  }
}

btnYes.addEventListener("click", () => {
  closePopup();
});

btnNo.addEventListener("click", () => {
  clearInterval(countdownTimer);
  countdownTimer = null;
  handleNoResponse();
});

function handleNoResponse() {
  modalNormal.classList.add("hidden");
  modalEscalate.classList.remove("hidden");

  setTimeout(() => {
    closePopup();
    showScreen("alert");
  }, 2500);
}


// =========================================================
//  ALERT SCREEN — geolocation + Google Maps + SMS (updated)
// =========================================================

function startAlertScreen() {
  // Reset UI
  locLatRow.classList.add("hidden");
  locLngRow.classList.add("hidden");
  locAccRow.classList.add("hidden");
  locMapsRow.classList.add("hidden");
  alertSuccessPill.classList.add("hidden");
  alertErrorPill.classList.add("hidden");
  smsStatusEl.classList.add("hidden");

  // Show/hide SOS pill based on how alert was triggered
  if (isSosTrigger) {
    sosSentPill.classList.remove("hidden");
  } else {
    sosSentPill.classList.add("hidden");
  }

  // Reset status text with animated dots
  locStatusText.innerHTML = "";
  locStatusText.textContent = "Fetching location";
  locStatusText.classList.add("loc-loading");
  const dotSpan = document.createElement("span");
  dotSpan.className = "dots";
  locStatusText.appendChild(dotSpan);

  // Fetch location then send SMS
  getLocation()
    .then(({ lat, lng, acc }) => {
      const mapsLink = buildMapsLink(lat, lng);

      // Update location UI
      locStatusText.innerHTML = "📍 Location acquired";
      locStatusText.classList.remove("loc-loading");

      locLatEl.textContent = lat.toFixed(6) + "°";
      locLngEl.textContent = lng.toFixed(6) + "°";
      locAccEl.textContent = "±" + acc + " m";

      locMapsLink.href = mapsLink;

      locLatRow.classList.remove("hidden");
      locLngRow.classList.remove("hidden");
      locAccRow.classList.remove("hidden");
      locMapsRow.classList.remove("hidden");

      alertSuccessPill.classList.remove("hidden");

      // Attempt SMS if a contact is saved
      const savedNumber = localStorage.getItem("emergencyContact");
      if (savedNumber) {
        trySendSMS(savedNumber, mapsLink);
      }
    })
    .catch((errMsg) => {
      showLocationError(errMsg);

      // Still try SMS without a location link
      const savedNumber = localStorage.getItem("emergencyContact");
      if (savedNumber) {
        const fallbackLink = "Location unavailable";
        trySendSMS(savedNumber, fallbackLink);
      }
    });
}

/**
 * trySendSMS
 * Wrapper around sendSMS() that updates the UI with status.
 */
async function trySendSMS(number, mapsLink) {
  showSmsStatus("sending", `⏳ Sending alert to ${number}...`);

  try {
    await sendSMS(number, mapsLink);
    showSmsStatus("sent", `✓ SMS sent to ${number}`);
  } catch (err) {
    console.error("SMS send error:", err);
    showSmsStatus("error", `⚠ SMS failed: ${err.message || "Check API key"}`);
  }
}

function showLocationError(msg) {
  locStatusText.innerHTML = "⚠ " + msg;
  locStatusText.classList.remove("loc-loading");
  alertErrorPill.classList.remove("hidden");
}

backFromAlert.addEventListener("click", () => {
  showScreen("home");
});


// =========================================================
//  SECRET KEYPAD
// =========================================================

keypadInput = "";

keypadGrid.addEventListener("click", function (event) {
  const key = event.target.closest(".key-btn");
  if (!key) return;
  if (key === kpClear || key === kpOk) return;

  const digit = key.getAttribute("data-key");
  if (!digit) return;
  if (keypadInput.length >= 4) return;

  keypadInput += digit;
  updateKeypadDots("idle");
  kpHint.textContent = keypadInput.length + " / 4";

  if (keypadInput.length === 4) {
    checkSecretCode();
  }
});

kpClear.addEventListener("click", () => {
  keypadInput = "";
  updateKeypadDots("idle");
  kpHint.textContent = "0 / 4";
});

kpOk.addEventListener("click", () => {
  if (keypadInput.length > 0) checkSecretCode();
});

function updateKeypadDots(status) {
  kpDots.forEach((dot, i) => {
    dot.classList.remove("filled", "wrong", "correct");
    if (i < keypadInput.length) {
      if (status === "wrong")        dot.classList.add("wrong");
      else if (status === "correct") dot.classList.add("correct");
      else                           dot.classList.add("filled");
    }
  });
}

function checkSecretCode() {
  if (keypadInput === SECRET_CODE) {
    updateKeypadDots("correct");
    kpHint.textContent = "Confirmed!";
    isSosTrigger = true;   // secret trigger counts as SOS
    setTimeout(() => {
      showScreen("alert");
    }, 550);
  } else {
    updateKeypadDots("wrong");
    kpHint.textContent = "Wrong code";
    kpDisplay.classList.add("shake");

    kpDisplay.addEventListener("animationend", () => {
      kpDisplay.classList.remove("shake");
    }, { once: true });

    setTimeout(() => {
      keypadInput = "";
      updateKeypadDots("idle");
      kpHint.textContent = "0 / 4";
    }, 850);
  }
}

function resetKeypad() {
  keypadInput = "";
  updateKeypadDots("idle");
  kpHint.textContent = "0 / 4";
}

backFromSecret.addEventListener("click", () => {
  showScreen("home");
});


// =========================================================
//  KEYBOARD SUPPORT — physical keyboard for secret keypad
// =========================================================
document.addEventListener("keydown", function (e) {
  if (currentScreen !== "secret") return;

  if (e.key >= "0" && e.key <= "9") {
    if (keypadInput.length < 4) {
      keypadInput += e.key;
      updateKeypadDots("idle");
      kpHint.textContent = keypadInput.length + " / 4";
      if (keypadInput.length === 4) checkSecretCode();
    }
  }

  if (e.key === "Backspace") {
    keypadInput = keypadInput.slice(0, -1);
    updateKeypadDots("idle");
    kpHint.textContent = keypadInput.length + " / 4";
  }

  if (e.key === "Enter") {
    if (keypadInput.length > 0) checkSecretCode();
  }
});