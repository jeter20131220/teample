<template>
    <div v-if="isLanguagePage" class="lang-content">
        <button @click="chooseLang()" class="main-btn">
            開始
        </button>
    </div>

    <div v-else class="ai-wrap">
        <!-- 背景影片（直式） -->
        <div class="video-layer">
            <video ref="videoEl" class="bg-video" autoplay muted playsinline :loop="isLoop" :src="videoSrc"></video>
            <audio ref="audioEl"></audio>
        </div>

        <!-- 上方狀態列 -->
        <div class="topbar">
            <div class="ws-pill">
                <span class="dot" :class="{ ok: isConnected }"></span>
                <span class="ws-text">{{ isConnected ? "已連線" : "未連線" }}</span>
            </div>

            <button class="history-btn" type="button" @click="openHistory">
                對話紀錄 ({{ history.length }})
            </button>
        </div>

        <div v-if="speechBubble.show" class="speech-bubble">
            <div class="speech-bubble-text">{{ speechBubble.text }}</div>
        </div>

        <!-- 泡泡訊息（5秒後消失） -->
        <div class="bubble-lane">
            <TransitionGroup name="bubble" tag="div" class="bubble-stack">
                <div v-for="m in visibleMessages" :key="m.id" class="bubble" :class="m.role">
                    <div class="bubble-text">{{ m.text }}</div>
                    <div class="bubble-meta">
                        <span class="tag">{{ m.role === "ai" ? "AI" : "你" }}</span>
                        <span class="time">{{ fmtTime(m.ts) }}</span>
                    </div>
                </div>
            </TransitionGroup>
        </div>

        <!-- 底部透明輸入區 -->
        <div class="composer">
            <div class="composer-glass">
                        <!-- <input
                v-model="input"
                class="chat-input"
                placeholder="請輸入訊息..."
                @keydown.enter.prevent="send()"
                /> -->

                        <!-- <button class="send-btn" type="button" @click="send()" :disabled="!canSend">
                送出
                </button> -->
                <button class="mic-btn" type="button" :class="{ on: isListening }" @click="toggleListening"
                    :aria-label="isListening ? '停止錄音' : '開始錄音'">
                    <!-- mic icon svg -->
                    <svg class="mic-ico" viewBox="0 0 24 24" fill="none">
                        <path d="M12 14c1.66 0 3-1.34 3-3V6a3 3 0 10-6 0v5c0 1.66 1.34 3 3 3z" stroke="currentColor"
                            stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
                        <path d="M19 11a7 7 0 01-14 0" stroke="currentColor" stroke-width="1.7"
                            stroke-linecap="round" />
                        <path d="M12 18v3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                        <path d="M8 21h8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                    </svg>
                </button>
            </div>
        </div>

        <!-- 半透明歷史面板 -->
        <div class="modal" v-if="isHistoryOpen" @click.self="closeHistory">
            <div class="sheet">
                <div class="sheet-header">
                    <div class="sheet-title">
                        <div class="title">當前對話紀錄</div>
                        <div class="sub">{{ history.length }} 則</div>
                    </div>

                    <div class="sheet-actions">
                        <button class="ghost-btn" type="button" @click="clearHistory">清空</button>
                        <button class="close-btn" type="button" @click="closeHistory">關閉</button>
                    </div>
                </div>

                <div class="sheet-body" ref="historyEl">
                    <div v-for="m in history" :key="m.id" class="log-item" :class="m.role">
                        <div class="log-top">
                            <span class="badge">{{ m.role === "ai" ? "AI" : "USER" }}</span>
                            <span class="log-time">{{ fmtTime(m.ts) }}</span>
                        </div>
                        <div class="log-text">{{ m.text }}</div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";

const WS_URL = "wss://cmm.ai:6003/ws";

const isLoop = ref(true);

/** 你的直式影片 */
const videoSrc = ref("");

const IDLE_VIDEO = "https://cmm.ai/tzuchi.mp4";
const SPEAK_VIDEO = "https://cmm.ai/tzuchispeak_s.mp4";

const audioQueue = ref([]); // [{ url, text }]
const isPlayingAudio = ref(false);

const isSpeakingMode = ref(false);

let currentBubbleId = null;

async function enterSpeakingMode() {
    if (isSpeakingMode.value) return;
    isSpeakingMode.value = true;

    isLoop.value = true;
    videoSrc.value = SPEAK_VIDEO;
    await nextTick();

    const v = videoEl.value;
    if (v) {
        v.currentTime = 0;
        v.play().catch(() => { });
    }
}

async function exitSpeakingMode() {
    if (!isSpeakingMode.value) return;
    isSpeakingMode.value = false;

    isLoop.value = true;
    videoSrc.value = IDLE_VIDEO;
    await nextTick();

    const v = videoEl.value;
    if (v) {
        v.currentTime = 0;
        v.play().catch(() => { });
    }
}

function enqueueAudio(url, text) {
    if (!url) return;
    audioQueue.value.push({ url, text: text ?? "" });
    pumpAudioQueue();
}

async function pumpAudioQueue() {
    if (isPlayingAudio.value) return;
    if (audioQueue.value.length === 0) return;

    isPlayingAudio.value = true;

    // ✅ 第一次進來才切 speak（不閃）
    await enterSpeakingMode();

    try {
        while (audioQueue.value.length > 0) {
            const { url, text } = audioQueue.value.shift();
            await playOneAudioSegment(url, text);
        }
    } catch (e) {
        console.warn("queue playback error:", e);
    } finally {
        isPlayingAudio.value = false;

        // ✅ 整批播完才移除泡泡
        if (currentBubbleId) {
            removeBubbleById(currentBubbleId);
            currentBubbleId = null;
        }

        // ✅ 全部播完才回 idle（不閃）
        await exitSpeakingMode();
    }
}

async function playOneAudioSegment(audioUrl, bubbleText) {
    await nextTick();

    const audio = audioEl.value;
    if (!audio) throw new Error("audio ref not ready");

    console.log("▶️ play audio:", audioUrl, bubbleText);

    // ✅ 只有第一次有文字時才 push 一次泡泡
    if (!currentBubbleId && bubbleText && bubbleText.trim() !== "") {
        currentBubbleId = pushMessage({
            role: "ai",
            text: bubbleText,
            autoDismiss: false,
        });
    }

    return new Promise((resolve) => {
        const cleanup = () => {
            audio.onended = null;
            audio.onerror = null;
            resolve();
        };

        audio.pause();
        audio.src = audioUrl;
        audio.currentTime = 0;
        audio.load();

        audio.onended = cleanup;
        audio.onerror = cleanup;

        audio.play().catch((err) => {
            console.warn("audio.play failed:", err);
            cleanup();
        });
    });
}




/** input */
const input = ref("");

/** 泡泡顯示（短暫）+ 完整紀錄 */
const visibleMessages = ref([]);
const history = ref([]);

/** 面板 */
const isHistoryOpen = ref(false);
const historyEl = ref(null);

/** 連線狀態 */
const isConnected = ref(false);


const videoEl = ref(null);

const audioEl = ref(null);

/** 泡泡顯示時間：5秒 */
const BUBBLE_TTL = 8000;
/** 同時顯示最多泡泡 */
const MAX_VISIBLE = 3;

const speechBubble = ref({
    show: false,
    text: "",
});

let isLanguagePage = ref(true);

let speechBubbleTimer = null;

async function chooseLang() {

    isLanguagePage.value = false;
    // 1️⃣ 停止音檔（如果有）
    if (audioEl.value) {
        audioEl.value.pause();
        audioEl.value.currentTime = 0;
    }

    // 2️⃣ 切回待機影片 + 開 loop
    isLoop.value = true;
    videoSrc.value = IDLE_VIDEO;

    // 3️⃣ 確保 DOM 更新後播放
    await nextTick();

    if (videoEl.value) {
        videoEl.value.currentTime = 0;
        videoEl.value.play().catch(() => { });
    }
}

function showSpeechBubble(text, ms = 1800) {
    speechBubble.value.text = text;
    speechBubble.value.show = true;
    clearTimeout(speechBubbleTimer);
    speechBubbleTimer = setTimeout(() => {
        speechBubble.value.show = false;
    }, ms);
}

/** WS */
let ws = null;
let reconnectTimer = null;
let reconnectAttempt = 0;

/** 送出可用 */
const canSend = computed(() => input.value.trim().length > 0);

/** id */
const uid = () => crypto?.randomUUID?.() ?? `id_${Date.now()}_${Math.random()}`;

/** 時間 */
const fmtTime = (d) => {
    const dt = new Date(d);
    const p2 = (n) => String(n).padStart(2, "0");
    return `${p2(dt.getHours())}:${p2(dt.getMinutes())}:${p2(dt.getSeconds())}`;
};

/** push：進 history + 進泡泡，泡泡 5 秒後消失 */
function pushMessage({ role, text, autoDismiss = true }) {
    const msg = {
        id: uid(),
        role, // 'ai' | 'user'
        text,
        ts: new Date(),
    };

    history.value.push(msg);
    visibleMessages.value.push(msg);

    while (visibleMessages.value.length > MAX_VISIBLE) {
        visibleMessages.value.shift();
    }

    // window.setTimeout(() => {
    //     const idx = visibleMessages.value.findIndex((m) => m.id === msg.id);
    //     if (idx !== -1) visibleMessages.value.splice(idx, 1);
    // }, BUBBLE_TTL);

    if (autoDismiss) {
        window.setTimeout(() => {
            removeBubbleById(msg.id);
        }, BUBBLE_TTL);
    }

    return msg.id; // ⭐ 關鍵：回傳 id
}

function removeBubbleById(id) {
    const idx = visibleMessages.value.findIndex(m => m.id === id);
    if (idx !== -1) visibleMessages.value.splice(idx, 1);
}

/** WS connect + reconnect */
function connectWS() {
    // 避免重複連線
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;

    ws = new WebSocket(WS_URL);

    ws.onopen = () => {
        isConnected.value = true;
        reconnectAttempt = 0;
        pushMessage({ role: "ai", text: "（系統）已連線客服服務" });
    };

    ws.onmessage = (event) => {
        const raw = event.data;
        console.log(event)

        console.log(raw)
        // 後端可能回 JSON 或純文字，這裡都接
        try {
            const obj = JSON.parse(raw);

            const text = obj.text ?? obj.answer ?? obj.content ?? "";
            // if (text) pushMessage({ role: "ai", text });
            // playAudioWithSpeakVideo(obj.url,text);
            enqueueAudio(obj.url, obj.content,); // ✅ 改成排隊
        } catch {
            pushMessage({ role: "ai", text: String(raw) });
        }
    };

    ws.onclose = () => {
        isConnected.value = false;
        scheduleReconnect();
    };

    ws.onerror = () => {
        isConnected.value = false;
        // 多數情況後續會觸發 close
    };
}

function scheduleReconnect() {
    if (reconnectTimer) return;

    reconnectAttempt += 1;
    const delay = Math.min(1000 * Math.pow(1.6, reconnectAttempt), 8000);

    reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        connectWS();
    }, delay);
}

/** ✅ 送給後端：完全符合 {"text":"..."} */
function sendToWS(text) {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
        pushMessage({ role: "ai", text: "（系統）目前未連線，稍後會自動重連" });
        return;
    }

    ws.send(JSON.stringify({ text })); // ⭐重點：符合後端格式
}

/** 使用者送出 */
function send() {
    const text = input.value.trim();
    console.log(text)
    if (!text) return;

    pushMessage({ role: "user", text });
    sendToWS(text);

    input.value = "";
}

/** history 面板 */
async function openHistory() {
    isHistoryOpen.value = true;
    await nextTick();
    if (historyEl.value) historyEl.value.scrollTop = historyEl.value.scrollHeight;
}
function closeHistory() {
    isHistoryOpen.value = false;
}
function clearHistory() {
    history.value = [];
    visibleMessages.value = [];
}

/** 初始化 */
onMounted(() => {
    // 初始歡迎詞（顯示 5 秒後消失，但會留在紀錄）
    //   pushMessage({
    //     role: "ai",
    //     text: "您好，歡迎您使用集仕多智能客服，請問有什麼可以為您服務的呢？",
    //   });

    connectWS();
});

onBeforeUnmount(() => {
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (ws) ws.close();
});

const isListening = ref(false);
let recognition = null;

/** ---------------- WebSpeech ---------------- */
function initSpeech() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
        toast("此瀏覽器不支援 WebSpeech（建議用 Chrome）");
        return false;
    }

    recognition = new SR();
    recognition.continuous = false;     // 一次一句
    recognition.interimResults = false; // 不要中間結果
    recognition.lang = "zh-TW";

    recognition.onstart = () => {
        isListening.value = true;
        showSpeechBubble("錄音中…");

    };

    recognition.onend = () => {
        isListening.value = false;
        showSpeechBubble("錄音結束");
    };

    recognition.onerror = (e) => {
        isListening.value = false;
        // 常見：not-allowed / service-not-allowed / no-speech / audio-capture
        toast(`語音辨識錯誤：${e.error}`);

        showSpeechBubble(`⚠️ 語音辨識錯誤：${e.error}`, 2200);
    };

    recognition.onresult = (event) => {
        const text = event.results?.[0]?.[0]?.transcript?.trim();
        if (!text) {
            showSpeechBubble("我沒聽清楚，再說一次？", 2000);
            return;
        }

        showSpeechBubble("📝 已辨識，送出中…", 1200);
        // 1) 顯示使用者泡泡 + 存紀錄
        pushMessage({ role: "user", text });

        // 2) 送 WS
        sendToWS(text);
        // sendToWS(`阿嬤印章沒有不見在抽屜裡`);

    };

    return true;
}

function startListening() {
    if (!recognition && !initSpeech()) return;
    try {
        recognition.start();
    } catch (e) {
        // 避免 already started
        console.warn("recognition.start failed:", e);
        toast("錄音啟動失敗，請再點一次");
    }
}

function stopListening() {
    try {
        recognition?.stop();
    } catch (e) {
        console.warn("recognition.stop failed:", e);
    }
}

function toggleListening() {
    if (isListening.value) stopListening();
    else startListening();
}


async function backToIdleVideo() {
    if (!videoEl.value) return;

    isLoop.value = true;
    videoSrc.value = IDLE_VIDEO;

    await nextTick();

    const video = videoEl.value;
    video.currentTime = 0;
    video.play().catch(() => { });
}

//    🎧 播放「音檔 + 說話影片」
// ================================ */
async function playAudioWithSpeakVideo(mp3Url, bubbleText) {
    console.log(mp3Url)
    if (!videoEl.value || !audioEl.value) return;

    const video = videoEl.value;
    const audio = audioEl.value;

    // ⭐ 1️⃣ 顯示泡泡，但不自動消失
    const bubbleId = pushMessage({
        role: "ai",
        text: bubbleText,
        autoDismiss: false, // ⭐ 關鍵
    });

    console.log("▶️ 播放音檔 + 說話影片:", mp3Url);

    /* 1️⃣ 切換為說話影片（loop） */
    isLoop.value = true;
    videoSrc.value = SPEAK_VIDEO;

    await nextTick(); // 確保 src 更新

    video.currentTime = 0;
    video.play().catch(() => { });

    /* 2️⃣ 播放 mp3（只播一次） */
    audio.src = mp3Url;
    audio.currentTime = 0;

    const playPromise = audio.play();
    if (playPromise?.catch) {
        playPromise.catch(err => {
            console.warn("audio play failed:", err);
        });
    }

    /* 3️⃣ 音檔播完 → 回到待機影片 */
    audio.onended = () => {
        console.log("🔁 音檔結束，回到待機影片");
        backToIdleVideo();
        removeBubbleById(bubbleId); // ⭐ 核心
    };
}

</script>

<style lang="scss" scoped>
/* 主容器 */
.ai-wrap {
    position: relative;
    width: 100%;
    height: 100vh;
    overflow: hidden;
    background: #000;
}

/* 影片底 */
.video-layer {
    position: absolute;
    inset: 0;
    z-index: 0;
}

.bg-video {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    background: #000;
}

/* 上方 bar */
.topbar {
    position: absolute;
    left: 14px;
    right: 14px;
    top: 14px;
    z-index: 20;
    display: flex;
    justify-content: space-between;
    align-items: center;
}

.ws-pill {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 999px;
    background: rgba(6, 24, 34, 0.45);
    border: 1px solid rgba(255, 255, 255, 0.1);
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
}

.dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #ff5b6e;
    box-shadow: 0 0 0 6px rgba(255, 91, 110, 0.18);
}

.dot.ok {
    background: #2cffb5;
    box-shadow: 0 0 0 6px rgba(44, 255, 181, 0.14);
}

.ws-text {
    font-size: 12px;
    color: rgba(255, 255, 255, 0.75);
}

.history-btn {
    border: 1px solid rgba(40, 230, 200, 0.22);
    background: rgba(40, 230, 200, 0.12);
    color: rgba(255, 255, 255, 0.9);
    border-radius: 999px;
    padding: 9px 12px;
    font-size: 13px;
}

/* 泡泡區 */
.bubble-lane {
    position: absolute;
    left: 14px;
    right: 14px;
    bottom: 92px;
    z-index: 15;
    pointer-events: none;
}

.bubble-stack {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.bubble {
    width: fit-content;
    max-width: 92%;
    padding: 12px 14px;
    border-radius: 18px;
    background: rgba(6, 24, 34, 0.38);
    border: 1px solid rgba(40, 230, 200, 0.18);
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    box-shadow: 0 14px 40px rgba(0, 0, 0, 0.28);
    color: rgba(255, 255, 255, 0.92);
}

.bubble.user {
    margin-left: auto;
    background: rgba(10, 38, 48, 0.42);
    border-color: rgba(40, 230, 200, 0.28);
}

.bubble.ai {
    margin-right: auto;
}

.bubble-text {
    font-size: 15px;
    line-height: 1.35;
    white-space: pre-wrap;
    word-break: break-word;
}

.bubble-meta {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 8px;
    font-size: 12px;
    color: rgba(255, 255, 255, 0.65);
}

.tag {
    padding: 2px 8px;
    border-radius: 999px;
    border: 1px solid rgba(40, 230, 200, 0.22);
    background: rgba(40, 230, 200, 0.1);
}

.time {
    opacity: 0.85;
}

/* 泡泡進出動畫 */
.bubble-enter-active,
.bubble-leave-active {
    transition: all 0.18s ease;
}

.bubble-enter-from {
    transform: translateY(8px);
    opacity: 0;
}

.bubble-leave-to {
    transform: translateY(-6px);
    opacity: 0;
}

/* 底部透明輸入區 */
.composer {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 18;
    padding: 12px 14px calc(12px + env(safe-area-inset-bottom));
    background: linear-gradient(180deg, transparent, rgba(0, 0, 0, 0.45));
}

.composer-glass {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 10px;
    border-radius: 18px;
    /* background: rgba(6, 24, 34, 0.22);  */
    /* border: 1px solid rgba(255, 255, 255, 0.1); */
    /* backdrop-filter: blur(12px); */
    /* -webkit-backdrop-filter: blur(12px); */
    /* box-shadow: 0 16px 46px rgba(0, 0, 0, 0.35); */
}

.chat-input {
    flex: 1;
    border: none;
    outline: none;
    background: transparent;
    color: rgba(255, 255, 255, 0.92);
    font-size: 15px;
}

.chat-input::placeholder {
    color: rgba(255, 255, 255, 0.52);
}

.send-btn {
    border: 1px solid rgba(40, 230, 200, 0.28);
    background: linear-gradient(180deg, rgba(40, 230, 200, 0.22), rgba(40, 230, 200, 0.1));
    color: rgba(255, 255, 255, 0.92);
    border-radius: 14px;
    padding: 10px 14px;
    font-size: 14px;
}

.send-btn:disabled {
    opacity: 0.5;
}

/* 半透明歷史面板 */
.modal {
    width: 100vw;
    position: absolute;
    inset: 0;
    z-index: 40;
    background: rgba(0, 0, 0, 0.55);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
    display: flex;
    justify-content: center;
    align-items: flex-end;
    padding: 14px;
    padding-bottom: calc(14px + env(safe-area-inset-bottom));
}

.sheet {
    width: 100%;
    height: min(70vh, 780px);
    border-radius: 20px;
    background: rgba(6, 24, 34, 0.72);
    border: 1px solid rgba(40, 230, 200, 0.18);
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.55);
    overflow: hidden;
    display: flex;
    flex-direction: column;
}

.sheet-header {
    padding: 12px 12px 10px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: radial-gradient(700px 220px at 30% 0%, rgba(40, 230, 200, 0.16), transparent 65%);
}

.sheet-title .title {
    color: #fff;
    font-weight: 700;
}

.sheet-title .sub {
    margin-top: 2px;
    font-size: 12px;
    color: rgba(255, 255, 255, 0.65);
}

.sheet-actions {
    display: flex;
    gap: 8px;
}

.ghost-btn,
.close-btn {
    border-radius: 12px;
    padding: 8px 10px;
    font-size: 13px;
    color: rgba(255, 255, 255, 0.88);
}

.ghost-btn {
    border: 1px solid rgba(255, 255, 255, 0.14);
    background: rgba(255, 255, 255, 0.06);
}

.close-btn {
    border: 1px solid rgba(40, 230, 200, 0.22);
    background: rgba(40, 230, 200, 0.12);
}

.sheet-body {
    padding: 12px;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.log-item {
    border-radius: 16px;
    border: 1px solid rgba(255, 255, 255, 0.08);
    background: rgba(0, 0, 0, 0.18);
    padding: 10px 12px;
}

.log-item.user {
    border-color: rgba(40, 230, 200, 0.16);
    background: rgba(40, 230, 200, 0.06);
}

.log-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 6px;
    color: rgba(255, 255, 255, 0.68);
    font-size: 12px;
}

.badge {
    padding: 2px 8px;
    border-radius: 999px;
    border: 1px solid rgba(40, 230, 200, 0.22);
    background: rgba(40, 230, 200, 0.1);
    color: rgba(255, 255, 255, 0.82);
}

.log-text {
    font-size: 14px;
    line-height: 1.35;
    color: rgba(255, 255, 255, 0.92);
    white-space: pre-wrap;
    word-break: break-word;
}

.mic-btn {
    width: 54px;
    height: 54px;
    border-radius: 999px;
    border: 1px solid rgba(40, 230, 200, 0.28);
    background: rgba(40, 230, 200, 0.12);
    color: rgba(255, 255, 255, 0.92);
    display: grid;
    place-items: center;
    transition: transform 0.12s ease, box-shadow 0.12s ease, background 0.12s ease;
}

.mic-btn:active {
    transform: scale(0.98);
}

.mic-btn.on {
    background: rgba(40, 230, 200, 0.22);
    box-shadow: 0 0 0 10px rgba(40, 230, 200, 0.10);
}

.mic-ico {
    width: 24px;
    height: 24px;
}

/* WebSpeech 上方置中泡泡 */
.speech-bubble {
    position: absolute;
    top: 50px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 25;
    padding: 10px 14px;
    border-radius: 999px;
    background: rgba(6, 24, 34, 0.62);
    border: 1px solid rgba(40, 230, 200, 0.22);
    color: rgba(255, 255, 255, 0.92);
    font-size: 13px;
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    box-shadow: 0 14px 40px rgba(0, 0, 0, 0.35);
    max-width: calc(100% - 28px);
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.speech-bubble-text {
    line-height: 1;
}

/* speech bubble transition */
.speech-enter-active,
.speech-leave-active {
    transition: all 0.16s ease;
}

.speech-enter-from {
    opacity: 0;
    transform: translateX(-50%) translateY(-6px);
}

.speech-leave-to {
    opacity: 0;
    transform: translateX(-50%) translateY(-6px);
}

.lang-content {
    width: 100%;
    height: 100vh;
    padding: 0 20vw;
    display: flex;
    align-items: center;
    justify-content: center;
    background-color: rgba(0, 0, 0, 0.5);
    background-blend-mode: multiply;
    background-image: url("@/assets/img/banner1.jpg");
    background-size: cover;
    background-position: center center;
    overflow: hidden;

    /* ⬅️ 關掉整頁捲動 */
    .main-btn {
        margin-bottom: 40px;

        &:last-child {
            margin-bottom: 0;
        }
    }

    .btn-list {
        max-width: 400px;
        display: flex;
        flex-direction: column;
    }
}
</style>
