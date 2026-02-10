<script setup>
import { ref, reactive, onMounted, watch, nextTick, computed, onBeforeUnmount } from "vue";
import { useRoute } from "vue-router";
// VR
import "aframe";
// i18n
import { useI18n } from "vue-i18n";
// Axios
import axios from "axios";
// Moment
// import moment from "moment";
// Animate
import "animate.css";
// Swiper
import { Swiper, SwiperSlide } from "swiper/vue";
import { Navigation, Pagination, Autoplay, A11y } from "swiper/modules";
import "swiper/css";
import "swiper/css/navigation";
import 'swiper/css/pagination'
// Recorder
import Recorder from "recorder-core";
import "recorder-core/src/engine/mp3";
import "recorder-core/src/engine/mp3-engine";
// QR Code
// import { QrcodeStream, QrcodeDropZone, QrcodeCapture } from "vue-qrcode-reader";
// Components
import Navbar from "../components/Navbar.vue";
// import TicketPurchase from "../components/TicketPurchase.vue";

const { t, locale } = useI18n();

const route = useRoute();
const routeParam = ref(null);

const activeView = ref("dialog"); // 預設顯示對話視窗
const activeView2 = ref('poem')
const isListening = ref(false);

onMounted(() => {
  // 取得當前路由參數
  routeParam.value = route.path.replace("/", "");
  console.log("網址參數", routeParam.value);
  window.addEventListener("resize", handleResize);
});

const userMessage = ref("");
let modules = [Navigation, Autoplay, Pagination, A11y]; // Swiper


// AI 客服回覆訊息
let messages = ref([]);

watch(messages.value, (val) => {
  console.log("messages", val);
  scrollToBottom();
  updateMenuHeight();
});

let ad = ref({}); // 彈跳視窗廣告
let qaQuery = reactive([]);

const chatArea = ref(null); // 對話框

// 滾動到對話框底部
const scrollToBottom = () => {
  setTimeout(() => {
    console.log("chatArea.value", chatArea.value.scrollHeight);

    chatArea.value.scrollTo({
      top: chatArea.value.scrollHeight,
      behavior: "smooth",
    });
  }, 100);
};

let questionList = ref([]);



// 傳送訊息
async function sendMessage() {
  console.log("sendMessage", userMessage.value);

  let message = userMessage.value;

  if (userMessage.value !== "") {
    questionList.value.push({
      q: !message ? "" : message,
      a: "",
    });

    if (message && message !== "") {
      // 使用者訊息
      messages.value.push({
        label: "text",
        author: "user",
        body: message,
      });
    } else {
      messages.value.push({
        label: "text",
        author: "ai",
        body: "抱歉，我沒有聽得很清楚，麻煩請您再說一次，謝謝。",
      });

      videoLoading.value = false;

      return;
    }

    scrollToBottom();
  } else {
    return;
  }


  userMessage.value = "";

  let url = `https://cmm.ai:8001/ask?question=${message}&top_k=10`;

  try {
    const response = await axios.post(url, questionList.value);
    console.log("response", response);
    console.log("回覆：", response.data.message);

    // videoLoading.value = true;


    if (response.status === 200) {
      console.log("response", response);
      userMessage.value = "";

      // handleTTS(response.data.message);
      // 暫停當前音訊
      // 回傳影片



      setTimeout(() => {
        messages.value.push({
          label: "text",
          author: "ai",
          body: response.data.answer,
        });

        if (response?.data?.mp4_url) {
          video.loop = false;
          console.log('有cache')
          playApiVideo(response.data.mp4_url)

        } else {
          console.log('沒有cache')
        }

        if (response.data.classification) {
          messages.value.push({
            label: "recommendation",
            author: "ai",
            sources: response.data.sources
          });
        }

        scrollToBottom();
      }, 300);

      questionList.value[questionList.value.length - 1].a =
        response.data.message;
      console.log("questionList.value", questionList.value);
    }

    console.log("messages.value", messages.value);
  } catch (error) {
    console.log("error", error);
    messages.value.splice(-1, 1); // 移除回覆中
    // alert("抱歉，我沒有聽得很清楚，麻煩請您再說一次，謝謝。")
    messages.value.push({
      label: "text",
      author: "ai",
      body: "抱歉，我沒有聽得很清楚，麻煩請您再說一次，謝謝。",
    });
    videoLoading.value = false;
  }
}

let hideMenu = ref(true); // 底部選單
let showInput = ref(true); // 輸入框

let video = ref(null);

function videoPlay() {
  console.log("播放中影片", videoSrc.value);
  if (videoSrc.value !== videoMuteSources.value) {
    video.value.loop = false;
  } else {
    video.value.loop = true; // 設置循環播放
  }
  video.value.load();
  video.value.play();
}

// 影片播放結束觸發
const onVideoEnded = () => {
  console.log("播放點頭影片");
  console.log("當前影片", currentAudio.value);
  // 清空音訊
  if (currentAudio.value) {
    currentAudio.value.pause();
    currentAudio.value.currentTime = 0;
    currentAudio.value = null;
  }

  // 播放點頭影片
  videoSrc.value = videoMuteSources.value;
  // video.value.loop = true; // 設置循環播放
  videoPlay();
  isVideoPause.value = true;
};

// 底部選單
const menu = ref(null);
const menuHeight = ref(0);

let isRotate = ref(false);
let isLanguagePage = ref(true);
let selectLang = ref("");
let chatLoading = ref(true);

watch(isLanguagePage, (val) => {
  if (!val) {
    setTimeout(updateMenuHeight, 500);
  }
});

const handleResize = () => {
  updateMenuHeight();
};

// 取得底部選單高度
const updateMenuHeight = () => {
  nextTick(() => {
    if (menu.value) {
      menuHeight.value = menu.value.clientHeight;
      chatLoading.value = false;
    }
  });
};


const WS_URL = "wss://cmm.ai:6003/ws";

const statusws = ref("idle"); // idle | connecting | open | closed | error
const messagesws = ref([]);
let ws = null;

function chooseLang(lang) {
  console.log("選擇語言：", lang);
  selectLang.value = lang;
  isLanguagePage.value = false;
  locale.value = lang; // i18n locale
  localStorage.setItem("lang", lang);
  console.log("這裡面有什麼", messages.value);

  // status.value = "connecting";
  ws = new WebSocket(WS_URL);

  ws.onopen = () => {
    // status.value = "open";
    console.log("WS connected");
  };

  ws.onmessage = (event) => {
    // 如果之後是 JSON，可以再 parse
    // messages.value.push(event.data);
    const data = JSON.parse(event.data);
    // 如果之後是 JSON，可以再 parse
    console.log('websocket',data)
    // ① 使用者 echo
    if (data.channel === "user_echo") {
      messages.value.push({
        label: "text",
        author: "user",
        body: data.content
      });
    }

    // ② AI 回覆
    if (data.channel === "ai_response") {
      // 文字回答
      if (data.answer) {
        messages.value.push({
          label: "text",
          author: "ai",
          body: data.answer
        });
      }

      // 推薦來源（卡片）
      if (Array.isArray(data.sources) && data.sources.length > 0) {
        messages.value.push({
          label: "recommendation",
          author: "ai",
          sources: data.sources
        });
      }
    }
  };

  ws.onerror = (err) => {
    // status.value = "error";
    console.error("WS error", err);
  };

  ws.onclose = () => {
    status.value = "closed";
    console.log("WS closed");
  };



  if (messages.value.length > 0) {
    console.log('messages 裡有內容');
  } else {
    messages.value.push({
      label: "text",
      author: "ai",
      body: t("prologue"),
    });

  }




  // 判斷語言修改 title
  const language = localStorage.getItem("lang") || "zh-tw";
  console.log("language", language);
  if (language === "zh-tw") {
    document.title = "ChoozMo AI智能客服";
  } else if (language === "en-us") {
    document.title = "ChoozMo AI Intelligent Customer Service";
  }

  // setAd();
  // handleClick();

  // 影片路徑
  loadVideoSources();
  let sources;
  console.log("videoSources.value", videoSources.value);
  if (language === "zh-tw") {
    sources = videoSources.value;
  } else if (language === "en-us") {
    sources = videoSourcesEn.value;
  }

  const randomIndex = Math.floor(Math.random() * sources.length);
  videoSrc.value = sources[randomIndex];
  hideAnchorPrologue.value = true;
  videoIndex.value = randomIndex + 1;

  console.log("messages.value", messages.value);

  setTimeout(() => {

    // videoPlay();
  }, 500);
}

onBeforeUnmount(() => {
  if (ws) {
    ws.close();
    ws = null;
  }
});

// 動態引入視頻文件
const videoSources = ref([]); // 開場白影片(中)
const videoSourcesEn = ref([]); // 開場白影片(英)
const videoMuteSources = ref([]); // 點頭影片(靜音)
const videoSpeakSources = ref([]); // 動嘴型影片

const loadVideoSources = async () => {
  videoSources.value = ["https://cmm.ai/tzuchi.mp4"];


  videoSourcesEn.value = [""];
  videoMuteSources.value = ["https://cmm.ai/tzuchi.mp4"];
  // videoSpeakSources.value = ["https://cmm.ai/chatbot/video/speak.mp4"];
  // videoSpeakSources.value = [new URL('@/assets/img/speak_s.mp4', import.meta.url).href];
  videoSpeakSources.value = ["https://cmm.ai/tzuchi.mp4"];

};

let videoSrc = ref("");
let hideAnchorPrologue = ref(false); // 顯示開場白 or 點頭影片
let videoIndex = ref(null); // 影片編號



let langList = reactive([
  {
    lang: "中文",
    value: "zh-tw",
  },

]);



let showAnchor = ref(false); // AI 主播影片
let currentAudio = ref(null); // 當前音訊




let videoLoading = ref(false);
let isAudioPlaying = ref(false); // 音訊播放狀態


// 音訊結束後暫停影片播放
const onAudioEnded = () => {
  // 清空音訊
  if (currentAudio.value) {
    currentAudio.value.pause();
    currentAudio.value.currentTime = 0;
    currentAudio.value = null;
  }

  // 播放點頭影片
  videoSrc.value = videoMuteSources.value;
  // video.value.loop = true; // 設置循環播放
  videoPlay();
};

// 判斷音訊是否為播放狀態
const onAudioPlay = () => {
  isAudioPlaying.value = true;
  console.log("isAudioPlaying.value", isAudioPlaying.value);
};

const onAudioPause = () => {
  isAudioPlaying.value = false;
  isVideoPause.value = false;
  console.log("isAudioPlaying.value", isAudioPlaying.value);
};

const audioURL = ref(null);
const audioFile = ref(null); // 音訊檔案

let recordTime = ref(0); // 錄音時間
let isRecording = ref(false); // 錄音狀態
let timer;

// 語音轉文字
async function handleAudioToText() {
  isRecording.value = false;
  let audioLang; // 音訊語言
  let lang = localStorage.getItem("lang");
  console.log("lang", lang);

  switch (lang) {
    case "zh-tw":
      audioLang = "ch";
      break;
    case "en-us":
      audioLang = "en-US";
      break;
    case "ja-jp":
      audioLang = "ja-JP";
      break;
    case "ko-kr":
      audioLang = "ko-KR";
      break;
    default:
      break;
  }

  let url = `https://cmm.ai:8077/whisper/?language_code=ch`;

  const formData = new FormData();
  formData.append("file", audioFile.value);

  try {
    console.log("audioFile.value", audioFile.value);
    const response = await axios.post(url, formData);
    console.log("語音轉文字 response", response);
    // showAnchor.value = false; // 關閉主播視窗

    // userMessage.value = response.data[0];
    // console.log(response.data.message);
    // userMessage.value = response.data.message;

    userMessage.value = response.data.message.CorrectedTranscript;

    // handleTTS(userMessage.value); // 取得語音回覆

    if (response.data.message !== "") {
      sendMessage(); // 傳送使用者訊息
    } else {
      if (showAnchor.value) {
        alert("語音辨識有誤，請重新錄製。");
        videoLoading.value = false;
        return;
      } else {
        messages.value.push({
          label: "text",
          author: "user",
          body: "語音辨識有誤，請重新錄製。",
        });
      }
    }
  } catch (error) {
    console.log("error", error);
  }
}

// 語音轉文字 (使用 recorder-core 錄音)
let rec, wave;

// 調用 open 請求錄音權限
let recOpen = function (success) {
  rec = Recorder({
    type: "mp3",
    sampleRate: 16000,
    bitRate: 16,
    onProcess: function (
      buffers,
      powerLevel,
      bufferDuration,
      bufferSampleRate,
      newBufferIdx,
      asyncEnd
    ) {
      wave &&
        wave.input(buffers[buffers.length - 1], powerLevel, bufferSampleRate);
    },
  });

  rec.open(
    function () {
      if (Recorder.WaveView) wave = Recorder.WaveView({ elem: ".recwave" });
      success && success();
    },
    function (msg, isUserNotAllow) {
      // 使用者未授權或不支援
      console.log((isUserNotAllow ? "UserNotAllow，" : "") + "無法錄音:" + msg);
    }
  );
};

/** 開始錄音 **/
function recStart() {
  togglePause("pause"); // 暫停影片音訊
  // 需先呼叫 recOpen() 開啟錄音後才能調用 start、stop 方法
  console.log("開始錄音");

  recOpen(function () {
    isRecording.value = true;

    // 開始計時
    timer = setInterval(() => {
      recordTime.value += 1;
    }, 1000);

    rec.start();
  });
}

/** 結束錄音 **/
function recStop() {
  videoLoading.value = true;
  rec.stop(
    function (blob, duration) {
      // 利用 URL 產生本地檔案位址，不用時需要 revokeObjectURL
      let localUrl = (window.URL || webkitURL).createObjectURL(blob); // 該 url 只能本地端使用 (例如給 audio.src 進行播放，或是給 a.href download 進行下載)
      console.log(blob, localUrl, "時長:" + duration + "ms");
      // rec.close(); // 釋放錄音資源 (若不釋放系統或瀏覽器將持續提示在錄音中)
      // rec = null;

      // 將 Blob 轉換為 File 對象
      audioFile.value = new File([blob], "recording.mp3", {
        type: "audio/mp3",
      });

      console.log("audioFile", audioFile.value);

      rec.close(); // 釋放錄音資源 (若不釋放系統或瀏覽器將持續提示在錄音中)
      rec = null;

      if (recordTime.value !== 0) {
        handleAudioToText(); // 語音轉文字
      } else {
        isRecording.value = false;
      }

      clearInterval(timer); // 清空計時秒數
      recordTime.value = 0;
    },
    function (msg) {
      console.log("錄音失敗：" + msg);
      rec.close(); // 可以透過 stop 方法的第 3 個參數來自動呼叫 close
      rec = null;
    }
  );
}



// 關閉主播視窗 (結束錄音)
function closeRec() {
  video.value.pause();
  isVideoPause.value = true;
  recordTime.value = 0;
  clearInterval(timer); // 清空計時秒數
  if (isRecording.value) {
    recStop();
  }
  showAnchor.value = false;
}

let isVideoPause = ref(true);

// AI 主播影片播放 & 暫停
function togglePause(val) {
  if (val === "pause") {
    // video.value.pause();
    isVideoPause.value = false;

    if (video.value) {
      video.value.pause();
    }
    if (currentAudio.value) {
      currentAudio.value.pause(); // 暫停音訊
    }
  } else {
    isVideoPause.value = true;

    if (video.value) {
      video.value.play();
    }
    if (currentAudio.value) {
      currentAudio.value.play(); // 播放音訊
      currentAudio.value.addEventListener("ended", onAudioEnded);
    }
  }
}


// 定義一個函式來印出解析度
function printCurrentResolution() {
  console.log("Current Width: " + window.innerWidth + "px");
  console.log("Current Height: " + window.innerHeight + "px");
}

// 初始印出
printCurrentResolution();

// 視窗調整大小時印出解析度
window.addEventListener("resize", printCurrentResolution);

const isMainVisible = ref(true); // 控制 main 顯示
const toggleDisplay = () => {
  isMainVisible.value = !isMainVisible.value; // 切換布林值
  chooseLang('zh-tw');
};
const isMobile = ref(false); // 偵測是否為行動裝置
// 偵測是否為行動裝置
const checkIfMobile = () => {
  isMobile.value = window.innerWidth <= 768; // 假設小於等於 768px 是行動裝置
};

onMounted(() => {
  checkIfMobile(); // 初始化檢查
  window.addEventListener('resize', checkIfMobile); // 偵測視窗大小改變

});


watch(isMobile, (newValue) => {
  if (newValue) {
    // console.log('小於768')
    isMainVisible.value = false; // 如果是行動裝置，初始隱藏 main
  } else {
    isMainVisible.value = true; // 如果不是行動裝置，顯示 main
    // chooseLang('zh-tw');
  }
});

const showModal = ref(false)
const status = ref('idle') // idle | listening | success | error
const transcriptTest = ref('')

const isTestMode = computed(() => showModal.value)
const supported = ref(false)


function openModal() {
  showModal.value = true

  startListening(showModal.value)

  status.value = 'idle'
  transcriptTest.value = ''
}

function closeModal() {
  showModal.value = false
  // 可以視情況 reset 狀態
}

let recognition



if ('webkitSpeechRecognition' in window) {

  const SpeechRecognition = window.webkitSpeechRecognition
  recognition = new SpeechRecognition()
  recognition.continuous = false
  recognition.lang = 'zh-TW'
  recognition.interimResults = true // ✅ 開啟即時辨識

  recognition.onstart = () => {
    isListening.value = true
    status.value = 'listening'
    transcriptTest.value = ''

  }

  recognition.onend = () => {
    isListening.value = false
    // 如果 listening 中就突然結束，且沒有結果 → 視為錯誤
    if (status.value === 'listening') {
      status.value = transcriptTest.value ? 'success' : 'error'
    }
  }

  recognition.onerror = (e) => {
    console.warn('speech error:', e.error)
    status.value = 'error'
  }

  recognition.onresult = (event) => {
    let interimTranscript = ''
    let finalTranscript = ''

    for (let i = event.resultIndex; i < event.results.length; ++i) {
      const transcript = event.results[i][0].transcript
      if (event.results[i].isFinal) {
        finalTranscript += transcript
      } else {
        interimTranscript += transcript
      }
    }

    // 顯示暫時文字（即時顯示辨識中內容）

    if (!isTestMode.value) {
      userMessage.value = finalTranscript + interimTranscript
    }


    // 如果已經是最終結果 → 呼叫 handleEnter()
    if (finalTranscript) {
      if (isTestMode.value) {
        // 目前是 TEST 模式（彈跳視窗）
        console.log(finalTranscript + interimTranscript)
        transcriptTest.value = finalTranscript + interimTranscript
      } else {
        // 目前是正式語音模式
        sendMessage()
      }


    }
  }
} else {
  console.warn('這個瀏覽器不支援語音辨識')
}

const toast = reactive({
  show: false,
  text: "",
});

let toastTimer = null;

function showToast(text, ms = 3000) {
  toast.text = text;
  toast.show = true;

  // 連點時，重置倒數
  if (toastTimer) clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.show = false;
    toastTimer = null;
  }, ms);
}

function startListening(type) {
  showToast("已開始聆聽，請說話…", 3000);
  if (!recognition) return
  if (type == "正式") {
    supported.value = false;
    // 目前是 TEST 模式（彈跳視窗）
  } else {
    supported.value = true;
    // 目前是正式語音模式
  }


  recognition.start()
}

onBeforeUnmount(() => {
  if (toastTimer) clearTimeout(toastTimer);
});

// 手機適合的一段長度（自己看要 50 / 80 都可以）
const MAX_DESC_MOBILE = 60



const expandedMap = ref({}) // { [id]: true/false }

const isExpanded2 = (id) => !!expandedMap.value[id]
const toggleExpanded = (id) => {
  expandedMap.value[id] = !expandedMap.value[id]
}
const needToggle = (text) => text && text.length > MAX_DESC_MOBILE


const isExpanded = ref(false)       // 點 icon 切換
const baseHeight = ref(window.innerHeight * 0.45)   // 收起高度
const expandedHeight = ref(window.innerHeight * 0.84) // 展開高度（原本你 onDragEnd 想要的高度）

const sheetHeight = computed(() => {
  return isExpanded.value ? expandedHeight.value : baseHeight.value
})
const toggleSheetSize = () => {
  isExpanded.value = !isExpanded.value
}


const HANDLE_HEIGHT = 32   // ← 你 handle 的實際高度（請依你的 CSS 調整）
const menuHeight2 = ref(80) // 你在 mounted 裡會抓到真實高度

const chatAreaHeight = computed(() => {
  // 計算：抽屜高度 - handle - menu
  let h = sheetHeight.value - HANDLE_HEIGHT - menuHeight2.value

  // 至少不要小於 0
  return h > 0 ? h : 0
})

onMounted(() => {
  if (menu.value) {
    menuHeight2.value = menu.value.offsetHeight
  }
})

// 待機影片（靜音 loop）
const STANDBY_SRC = ["https://cmm.ai/tzuchi.mp4"]

const INTRO_SRC = ["https://cmm.ai/tzuchi.mp4"]

// 兩顆播放器 DOM
const videoA = ref(null)
const videoB = ref(null)

// 兩顆播放器的 src / 狀態
const srcA = ref(INTRO_SRC)    // 一開始 A 播開場白
const srcB = ref(STANDBY_SRC)
const loopA = ref(false)       // 開場白不要 loop
const loopB = ref(true)
const mutedA = ref(false)  // 預設靜音才能自動播放
const mutedB = ref(true)

// 誰在畫面上
const activePlayer = ref('A')
// 哪一顆正在預載下一支（等待 crossfade）
const pendingPlayer = ref(null)
// UI：首次開聲音的播放鍵
const showPlayButton = ref(true)


const isIntroPlaying = ref(true)

/** 把某顆設為「待機模式」 */
function setStandby(player) {
  const el = player === 'A' ? videoA.value : videoB.value
  const setLoop = player === 'A' ? loopA : loopB
  const setMuted = player === 'A' ? mutedA : mutedB
  const setSrc = player === 'A' ? srcA : srcB

  setLoop.value = true
  setMuted.value = true
  setSrc.value = STANDBY_SRC
  nextTick(() => {
    el?.load()
    el?.play().catch(() => { })
  })
}


/** 播放 API 影片：載到「目前不在畫面」的那顆，等 canplay 後 crossfade */
async function playApiVideo(url) {
  if (!url) return
  const inactive = activePlayer.value === 'A' ? 'B' : 'A'
  pendingPlayer.value = inactive

  // inactive 先關閉 loop、保持靜音預載
  if (inactive === 'A') {
    loopA.value = false
    mutedA.value = false
    srcA.value = url
    await nextTick()
    videoA.value?.load()
    videoA.value?.play().catch(() => { })
  } else {
    loopB.value = false
    mutedB.value = false
    srcB.value = url
    await nextTick()
    videoB.value?.load()
    videoB.value?.play().catch(() => { })
  }
}
/** 當預載那顆 ready，才切過去（產生淡入淡出） */
function onCanPlay(player) {
  if (pendingPlayer.value !== player) return
  activePlayer.value = player          // 觸發 CSS opacity crossfade
  pendingPlayer.value = null
}




/** API 影片播完：切回另一顆當待機，並可在這裡再打 API 拿下一支 */
function onEnded(player) {
  // 播放完的這顆改回待機
  setStandby(player)
  // 下一支影片（示範：自動再打 API）
  //   requestNextFromApi()
}




</script>

<template>

  <main>
    <!-- <Navbar /> -->
    <div v-if="isLanguagePage" class="lang-content">
      <button v-for="(item, index) in langList" :key="index" @click="chooseLang(item.value)" class="main-btn">
        {{ item.lang }}
      </button>
    </div>
    <div v-else class="main-containar">
      <!-- <div class="video-content"  @touchmove.prevent> -->
      <div class="video-wrapper" @touchmove.prevent>

        <!-- <video ref="video" preload playsinline @ended="onVideoEnded">
          <source :src="videoSrc" type="video/mp4" />

          Your browser does not support the video tag.
        </video> -->

        <!-- Player A -->
        <video ref="videoA" :src="srcA" class="v" :class="activePlayer === 'A' ? 'on' : 'off'" :loop="loopA"
          :muted="mutedA" playsinline autoplay preload="auto" @canplay="onCanPlay('A')" @ended="onEnded('A')"></video>

        <!-- Player B -->
        <video ref="videoB" :src="srcB" class="v" :class="activePlayer === 'B' ? 'on' : 'off'" :loop="loopB"
          :muted="mutedB" playsinline autoplay preload="auto" @canplay="onCanPlay('B')" @ended="onEnded('B')"></video>

        <!-- <div v-if="videoLoading" class="video-progress">
          <v-progress-circular
            color="loading"
            indeterminate
          ></v-progress-circular>
        </div> -->

        <div v-if="videoLoading" class="video-mask">
          <div class="video-mask-overlay">
            <p>請稍候…</p>
          </div>
        </div>


        <button v-if="isVideoPause" @click="togglePause('pause')" class="control-btn">
          <img src="../assets/img/pause-button.png" alt="" />
        </button>

        <button v-else @click="togglePause('play')" class="control-btn">
          <img src="../assets/img/play-button.png" alt="" />
        </button>

        <!-- 右下角的驚嘆號按鈕（你想放哪就放哪） -->
        <button type="button" class="speech-test-trigger" @click="openModal" title="測試語音辨識">
          <!-- 驚嘆號 SVG -->
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="icon">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="13" />
            <circle cx="12" cy="17" r="1" />
          </svg>
        </button>

      </div>

      <div class="sec01" :style="{ height: sheetHeight + 'px' }" ref="sheet">
        <!-- 拉桿（grabber） -->
        <div class="chat-content">
          <!-- <div class="sheet-handle" @mousedown="onDragStart" @touchstart.prevent="onDragStart"></div>
            -->
          <!-- 拉桿改成「點擊放大/縮小」 -->
          <div class="sheet-handle" @click="toggleSheetSize">
            <!-- <span class="sheet-handle-bar"></span> -->
            <!-- 小小 icon，自己換成你要的圖示也 ok -->
            <button type="button" class="sheet-toggle-btn text-main">
              <svg v-if="!isExpanded" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="size-6">
                <path d="M4 9V4h5" />
                <path d="M4 4l6 6" />
                <path d="M15 4h5v5" />
                <path d="M20 4l-6 6" />
                <path d="M4 15v5h5" />
                <path d="M4 20l6-6" />
                <path d="M15 20h5v-5" />
                <path d="M20 20l-6-6" />
              </svg>
              <svg v-else xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="size-6">

                <!-- 左上箭頭 → 中心 -->
                <path d="M4 6l3 3" />
                <path d="M7 4v5H2" />

                <!-- 右上箭頭 → 中心 -->
                <path d="M20 6l-3 3" />
                <path d="M17 4v5h5" />

                <!-- 左下箭頭 → 中心 -->
                <path d="M4 18l3-3" />
                <path d="M7 20v-5H2" />

                <!-- 右下箭頭 → 中心 -->
                <path d="M20 18l-3-3" />
                <path d="M17 20v-5h5" />
              </svg>
            </button>
          </div>

          <section ref="chatArea" class="chat-area" :class="{ 'area-open': isRotate, 'hide-menu': hideMenu }" :style="{
            height: chatAreaHeight + 10 + 'px',
            paddingBottom: !hideMenu ? menuHeight + 20 + 'px' : '70px',
          }">
            <div v-for="message in messages" class="message-content">
              <p v-if="message.label === 'text'" class="message animate__animated" :class="{
                'message-out': message.author === 'user',
                'message-in': message.author !== 'user',
                animate__fadeInRight: message.author === 'user',
                animate__fadeInLeft: message.author !== 'user',
              }" v-html="message.body"></p>
              <div v-else-if="message.label === 'recommendation'" class="ticket-carousel">
                <Swiper :modules="modules" :space-between="16" slidesPerView="1.3" :breakpoints="{
                  640: { slidesPerView: 1.15, spaceBetween: 16 },
                  768: { slidesPerView: 1.3, spaceBetween: 18 },
                  1024: { slidesPerView: 3, spaceBetween: 20 }
                }" :navigation="true" :pagination="{ clickable: true }" class="ticket-swiper">
                  <SwiperSlide v-for="it in message.sources" :key="it.id">
                    <article class="card">
                      <!-- 圖片區 -->
                      <div class="thumb" v-if="it.image">
                        <img :src="it.image" :alt="it.name" />
                      </div>
                      <header class="card-head">
                        <h3 class="title" :title="it.name">{{ it.name }}</h3>
                        <!-- <span class="score" v-if="it.score !== null">{{ it.score.toFixed(3) }}</span> -->
                      </header>
                      <p class="location" :title="it.location">
                        <svg class="i i-pin" viewBox="0 0 24 24">
                          <path
                            d="M12 22s7-4.35 7-11a7 7 0 1 0-14 0c0 6.65 7 11 7 11zM12 12.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z" />
                        </svg>
                        <span>{{ it.location }}</span>
                      </p>
                      <div class="desc">
                        <!-- <p class="line-clamp">{{ it.description }}</p> -->
                        <!-- 沒展開 = 顯示截斷版 -->
                        <div class="desc-inner" :class="{ 'is-expanded': isExpanded2(it.id) }">
                          {{ it.description }}
                        </div>
                        <div class="text-center">
                          <button v-if="needToggle(it.description)" class="toggle-desc" type="button"
                            @click="toggleExpanded(it.id)">
                            {{ isExpanded2(it.id) ? '收起' : '展開' }}
                          </button>
                        </div>
                      </div>
                      <footer class="actions">
                        <!-- <button class="btn ghost" @click="$emit('add', it)">加入行程</button> -->
                        <a class="btn main" :href="it.url" target="_blank" rel="noopener">
                          查看官網
                        </a>
                      </footer>
                    </article>
                  </SwiperSlide>
                </Swiper>
              </div>
            </div>
          </section>
          <!-- 底部選單 -->
          <div ref="menu">
            <div class="d-flex align-center position-relative">
              <div class="w-100 d-flex align-center justify-center">
                <!-- 對話輸入框 -->
                <form @submit.prevent="sendMessage()" class="chat-inputs" :class="{ 'd-none': !showInput }">
                  <input v-model="userMessage" type="text" placeholder="請 輸 入 訊 息..." />
                  <button class="px-4 py-3 absolute right-14"
                    :class="isListening ? 'text-red animate-pulse' : 'text-main'" style="bottom: 15px"
                    @click="startListening('正式')">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5"
                      stroke="currentColor" class="size-6">
                      <path stroke-linecap="round" stroke-linejoin="round"
                        d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z" />
                    </svg>
                  </button>
                  <button type="submit" class="submit">
                    <img src="../assets/img/right.png" alt="" />
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      </div>


      <!-- 彈跳視窗（簡易版 modal） -->
      <div v-if="showModal" class="modal-backdrop">
        <div class="modal">
          <h2 class="modal-title">語音辨識測試</h2>

          <!-- <p class="modal-desc">
            按下「開始測試」後，對著手機說一句話（例如：
            <strong>「測試測試」</strong>）。<br />
            如果下面能出現正確文字，代表 Web Speech 功能沒問題。
          </p> -->

          <div class="status">
            <template v-if="!supported">
              <span class="status-badge status-error">
                目前瀏覽器不支援 Web Speech API（webkitSpeechRecognition）
              </span>
            </template>
            <template v-else>
              <span v-if="status === 'idle'" class="status-badge status-idle">
                尚未開始測試
              </span>
              <span v-else-if="status === 'listening'" class="status-badge status-listening">
                🎤 正在聽，請開始說話…
              </span>
              <span v-else-if="status === 'success'" class="status-badge status-success">
                ✅ 測試完成，請確認辨識內容
              </span>
              <span v-else-if="status === 'error'" class="status-badge status-error">
                ⚠️ 測試失敗，請再試一次（檢查麥克風權限 / 網路）
              </span>
            </template>
          </div>

          <div class="result-box">
            <div class="result-label">辨識結果：</div>
            <div class="result-text">
              <span v-if="transcriptTest">{{ transcriptTest }}</span>
              <span v-else class="placeholder">（還沒有文字）</span>
            </div>
          </div>

          <div class="actions">
            <!-- <button type="button" class="btn" :disabled="!supported || status === 'listening'">
              {{ supported ? '開始測試' : '不支援語音辨識' }}
            </button> -->

            <button type="button" class="btn" @click="closeModal">
              關閉
            </button>
          </div>
        </div>
      </div>

    </div>

    <transition name="toast">
      <div v-if="toast.show" class="toast">
        {{ toast.text }}
      </div>
    </transition>
  </main>

</template>


<style lang="scss">
main {
  // height: 120vh;
  // display: flex;
  background-color: rgba(0, 0, 0, 0.5);
  background-blend-mode: multiply;
  background-image: url("@/assets/img/banner1.jpg");
  background-size: cover;
  background-position: center center;
  overflow: hidden;
  /* ⬅️ 關掉整頁捲動 */
}

.test-btn {
  font-size: 1.2rem;
  height: 10vh;
  margin: .5rem;
  position: fixed;
  bottom: 0;
  right: .5rem;
  z-index: 1000;
  width: 100%;
  display: flex;
  justify-content: end;

  button {
    width: 60px;
    // height: 60px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    background-color: var(--main-color);
    border-radius: 100px;
  }
}

.main-btn {
  padding: 16px 70px;
  font-size: 22px;
  font-weight: 600;
  border: none;
  border-radius: 100px;
  letter-spacing: 2px;
  color: white;
  background-color: var(--main-color);
  cursor: pointer;
  transition: all 0.3s;

  &:hover {
    opacity: 0.7;
  }
}

.lang-content {
  width: 100%;
  height: 100vh;
  padding: 0 20vw;
  display: flex;
  align-items: center;
  justify-content: center;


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

.main-containar {
  // position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  position: fixed;
  /* 🔥 直接把整個 app 固定住 */
  inset: 0;

  .video-wrapper {
    position: relative;
    width: 100%;
    height: 100vh;
    aspect-ratio: 16 / 9;
    background: #000;
    overflow: hidden;

    .control-btn {
      width: 33px;
      height: 33px;
      display: flex;
      align-items: center;
      justify-content: center;
      position: absolute;
      z-index: 50;
      top: 30px;
      right: 10px;
      background: var(--main-color);
      border: none;
      border-radius: 100px;

      @media (min-width: 1440px) {
        width: 50px;
        height: 50px;
        right: 14px;
      }


      @media (min-width: 1281px) and (max-width: 1440px) {
        width: 60px;
        height: 60px;
        right: 14px;
      }

      @media (min-width: 1025px) and (max-width: 1280px) {
        width: 50px;
        height: 50px;
        right: 14px;
      }

      img {
        width: 25px;
        filter: invert(100%) sepia(0%) saturate(0%) hue-rotate(93deg) brightness(103%) contrast(103%);



        @media (width: 1080px) and (height: 1920px) and (orientation: portrait) {
          width: 40px;
          height: 40px;

        }

        @media (min-width: 1440px) {
          width: 40px;
          height: 40px;
          right: 14px;
        }




        @media (min-width: 1281px) and (max-width: 1440px) {
          width: 40px;
          height: 40px;
          right: 14px;
        }

        @media (min-width: 1025px) and (max-width: 1280px) {
          width: 40px;
          height: 40px;
          right: 14px;
        }
      }
    }
  }

  // .video-wrapper .video {
  //   position: absolute;
  //   inset: 0;
  //   width: 100%;
  //   height: 100%;
  //   object-fit: cover;
  //   transition: opacity 0.35s ease;
  // }

  /* 顯示中的影片 */
  .video--active {
    opacity: 1;
    pointer-events: auto;
  }

  /* 背景預載的影片（不可見） */
  .video--inactive {
    opacity: 0;
    pointer-events: none;
  }

  .video-content {
    position: absolute;
    inset: 0;
    // position: fixed;
    // top:0px;
    touch-action: none;
    height: 100vh;
    display: flex;
    justify-content: center;
    transform: scale(1);
    overflow: hidden;

    @media (min-width: 1440px) {
      height: 100vh;
    }

    @media (min-width: 1281px) and (max-width: 1440px) {
      height: 100vh;
    }

    @media (min-width: 1025px) and (max-width: 1280px) {
      height: 100vh;
    }

    video {
      width: 130%;
      margin-top: -100px;
      // height: 100%;
      // position: fixed;
      // top: -65px;
      // left: -40px;
      z-index: 10;
      // margin-top: -00px;


      @media (max-width: 575px) {
        // top: -20px;
      }

      @media (max-width: 375px) {
        // top: 40px;
      }
    }



    .control-item {
      display: flex;
      justify-content: end;
      flex-direction: column;
      z-index: 10;
      position: absolute;
      bottom: 30px;

      @media (max-width: 375px) {
        height: 29vh;
      }

      p {
        color: red;
        font-size: 0.875rem;
        font-weight: bold;
        letter-spacing: 1px;
        text-shadow: -1px -1px 0 #fff, 1px -1px 0 #fff, -1px 1px 0 #fff,
          1px 1px 0 #fff;

        @media (min-width: 1440px) {
          font-size: 2rem;
        }
      }
    }
  }

  .fortune-content {
    // position: fixed;
    /* 或 absolute，看你要隨卷動還是固定 */
    // bottom: 40px;
    /* 固定在下方，可依需要改 top: 50px; 等 */
    // left: 50%;
    // transform: translateX(-50%);
    margin-top: 50px;
    margin-right: auto;
    margin-left: auto;
    width: 95%;
    height: 37vh;
    z-index: 100;
    letter-spacing: 1px;
    background: rgba(255, 255, 255, 0.6);
    /* 半透明白背景，可改顏色 */
    backdrop-filter: blur(2px);
    /* 毛玻璃效果 */
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
    border-radius: 1rem;
    padding: 30px;
    text-align: center;
    display: flex;
    justify-content: center;
    align-items: center;

    .frame {
      display: flex;
      /* 可自由排版 */
      justify-content: center;
      align-items: center;
      min-width: 0;
      /* iOS flex 溢出 bug */
      min-height: 0;

    }

    .gold-text,
    h2,
    p {
      // font-family: 'Ma Shan Zheng', cursive;
      color: #77620C;
      // font-weight: bold;
      font-size: 28px;
      letter-spacing: 3px;
      /* 增加字距，模仿書法排列感 */
      // writing-mode: vertical-rl;
      /* 直書排列 */

      writing-mode: vertical-rl;
      text-orientation: upright;
      /* 避免在 flex/grid 直接直排 */
      white-space: nowrap;
      /* 直排不要自動換行 */
      line-height: 1.8;
      /* 行距自己控 */
      letter-spacing: 0.1em;
      /* 視覺置中微調 */
      -webkit-text-size-adjust: 100%;
      /* iOS 自動放大字修正 */
      transform: translateZ(0);
      /* 合成層避免亂跳 */
      contain: layout paint;
      /* iOS 16+ 排版隔離，較穩 */
      flex: 0 0 auto;
      /* 若 .v-text 是 flex item */
    }
  }

  .text-content {
    // position: fixed;
    /* 或 absolute，看你要隨卷動還是固定 */
    // bottom: 40px;
    /* 固定在下方，可依需要改 top: 50px; 等 */
    // left: 50%;
    // transform: translateX(-50%);
    margin-top: 50px;
    margin-right: auto;
    margin-left: auto;
    width: 90%;
    height: 37vh;
    z-index: 100;
    letter-spacing: 1px;
    background: rgba(255, 255, 255, 0.6);
    /* 半透明白背景，可改顏色 */
    backdrop-filter: blur(2px);
    /* 毛玻璃效果 */
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
    border-radius: 1rem;
    padding: 10px;

    h2 {
      // font-family: "Iansui", cursive;
      //  font-family: "Ma Shan Zheng", cursive;

      font-size: 20px;
      color: #77620C;
      // font-weight: 400;
      font-style: normal;
      text-align: center;
      /* 金棕色 */

      // margin-bottom: 5px;
      // text-shadow:
      //   1px 1px 2px rgba(0, 0, 0, 0.4),
      //   0 0 8px rgba(255, 255, 200, 0.6);
      letter-spacing: 2px;
    }

    p {
      color: #77620C;
      // font-family: "Iansui", cursive;
      //  font-family: "Ma Shan Zheng", cursive;
      font-size: 16px;
      font-weight: 400;
      font-style: normal;
      line-height: 1.8;
      text-align: justify;
      text-shadow:
        0 0 2px rgba(255, 255, 200, 0.6),
        1px 1px 2px rgba(0, 0, 0, 0.25);
      -webkit-font-smoothing: antialiased;
      /* Mac: 柔化鋸齒 */
      -moz-osx-font-smoothing: grayscale;
      /* Firefox: 平滑渲染 */
      text-rendering: geometricPrecision;
      /* 讓筆畫更均勻 */
    }
  }

  .chat-content {
    // position: fixed;
    /* 或 absolute，看你要隨卷動還是固定 */
    // bottom: 10px;
    /* 固定在下方，可依需要改 top: 50px; 等 */
    // left: 50%;
    // transform: translateX(-50%);
    // margin-top: 50px;
    margin-right: auto;
    margin-left: auto;

    width: 90%;
    // height: 45vh;
    // margin-top: 0;
    z-index: 100;
    border-radius: 10px 10px 0 0;
    letter-spacing: 1px;
    background: rgba(255, 255, 255, 0.6);
    /* 半透明白背景，可改顏色 */
    backdrop-filter: blur(2px);
    /* 毛玻璃效果 */
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);

    flex: 1;
    /* 撐滿 sec01 */
    min-height: 0;
    /* 重要：允許內部縮小 */


    @media (min-width: 1440px) {
      margin-top: -20px;
      position: fixed;
      bottom: 100px;
      // width: 30%;
      width: 80%;
      right: 10%;
      height: 36vh;
    }

    // @media (min-width: 1281px) and (max-width: 1440px) {
    //   margin-top: -20px;
    //   position: fixed;
    //   top: 100px;
    //   width: 30%;
    //   right: 10%;
    //   height: 80vh;
    // }

    @media (min-width: 1025px) and (max-width: 1280px) {
      margin-top: -20px;
      position: fixed;
      bottom: 100px;
      width: 80%;
      right: 10%;
      height: 36vh;
    }

    .headline {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 25px;
      border-radius: 15px 15px 0 0;
      background-color: var(--main-color);

      h1 {
        font-size: 1.125rem;
        font-weight: 500;
        color: white;

        @media (min-width: 1440px) {
          font-size: 1.6rem;
        }

        @media (min-width: 1080px) {
          font-size: 1.3rem;
        }

        @media (max-width: 375px) {
          font-size: 0.875rem;
        }
      }

      button {
        padding-top: 3px;
        display: flex;
        align-items: center;
        border: none;
        background-color: transparent;
        cursor: pointer;

        img {
          width: 25px;
          height: 20px;
          transition: all 0.3s;
          transform: rotate(0deg);

          &.rotate {
            transform: rotate(180deg);
          }
        }
      }
    }

    .chat-area {
      display: flex;
      flex-direction: column;
      // background: var(--sub-color);
      // height: 45vh;
      padding: 0 1em 2em;
      overflow-x: hidden;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      overscroll-behavior-y: contain;
      /* 支援的瀏覽器會直接擋掉 scroll chaining */
      transition: all 0.3s;
      //  flex: 1;
      flex: 1;

      min-height: 0;

      /* 重要：讓他可以縮 */
      @media (min-width: 1440px) {
        height: 35vh;
      }



      &.area-open {
        height: 75vh;

        @media (max-width: 400px) {
          height: 67vh;
        }
      }
    }

    .message-content {
      display: flex;
      flex-direction: column;

      .message {
        max-width: 45%;
        border-radius: 20px;
        padding: 0.5em 1.2em;
        white-space: pre-line;

        &:first-child {
          margin-top: 0;
        }

        @media (min-width: 1440px) {
          max-width: 80%;
          font-size: 1.6rem;
        }

        @media (min-width: 1281px) and (max-width: 1440px) {
          max-width: 80%;
          font-size: 1.6rem;
        }

        @media (min-width: 1025px) and (max-width: 1280px) {
          max-width: 80%;
          font-size: 1.3rem;
        }

        @media (max-width: 600px) {
          max-width: 80%;
          font-size: 0.875rem;
        }

        &.message-out {
          margin-left: auto;
          background: var(--bg-grey);
          color: white;
        }

        &.message-in {
          margin-right: auto;
          background: #fff;
          color: black;
        }

        &.message-in,
        &.message-out {
          margin-top: 20px;
        }
      }

      .line-item {
        margin-top: 20px;

        img {
          max-width: 300px;
        }
      }
    }

    .chat-inputs {
      width: 100%;
      display: flex;
      padding: 10px 20px;
      background-color: white;

      input {
        width: 100%;
        border: none;

        &:focus-visible {
          outline: none;
        }
      }

      button {
        border: none;
        background: white;
        cursor: pointer;

        &:hover {
          img {
            opacity: 0.8;
          }
        }

        img {
          padding-top: 5px;
          transition: all 0.3s;
          // filter: invert(15%) sepia(57%) saturate(4442%) hue-rotate(293deg) brightness(88%) contrast(111%);/
        }
      }

      ::placeholder {
        font-size: 1rem;
        font-weight: 500;
        color: var(--main-color);
        opacity: 1;

        /* Firefox */
        @media (min-width: 1440px) {
          font-size: 1.6rem;

        }

        @media (min-width: 1281px) and (max-width: 1440px) {
          font-size: 1.6rem;

        }

        @media (min-width: 1025px) and (max-width: 1280px) {
          font-size: 1.6rem;

        }
      }

      ::-ms-input-placeholder {
        /* Edge 12 -18 */
        color: var(--sub-color);
      }
    }
  }
}

.video-progress {
  position: absolute;
  left: 50%;
  top: 40%;
  z-index: 100;
  transform: translate(-50%, -50%);
}

.v-expansion-panel-text {
  font-size: 0.875rem;
  line-height: 1.7;
}

/* 底部選單 */
.menu {
  // position: relative;
  z-index: 300;
  // left: 0;
  // bottom: 0px;
  // right: 0;
  color: var(--text-color);
  background-color: white;
  // border: 2px solid var(--sub-color);

  @media (min-width: 1440px) {
    position: static;
  }

  @media (min-width: 1281px) and (max-width: 1440px) {
    position: static;
  }

  @media (min-width: 1025px) and (max-width: 1280px) {
    position: static;
  }

  &.hide-menu table {
    height: 0;
    z-index: -1;
  }

  .icon {
    width: 80px;

    @media (max-width: 767px) {
      width: 50px;
    }
  }

  .question-btn {
    color: var(--main-color);
    font-size: 1.25rem;
    font-weight: 500;
    letter-spacing: 0.1rem;

    @media (max-width: 414px) {
      font-size: 1rem;
    }
  }
}

.lang-select {
  position: absolute;
  z-index: 100;
  bottom: 20px;
  right: 6px;
  // width: 150px;
  display: flex;
  flex-direction: column;

  @media (max-width: 575px) {
    width: 65px;
  }

  button {
    padding: 0.2rem 0.3rem;
    font-size: 0.875rem;
    color: #fff;
    background-color: var(--main-color);
    border: 4px solid transparent;
    border-radius: 100px;
    margin-bottom: 0.8rem;
    letter-spacing: 1px;

    &.active {
      border: 2px solid #fff;
    }
  }
}

.rec-btn {
  width: 5vw;
  height: 5vw;

  @media (min-width: 1440px) {
    width: 4vw !important;
    height: 4vw !important;
  }

  .v-icon--size-large {
    @media (min-width: 1440px) {
      font-size: 2.5vw;
    }
  }
}

.video-mask {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100vh;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 999;

  @media (max-width: 575px) {
    height: 50vh;
  }

  .video-mask-overlay {
    p {
      color: white;
      font-size: 24px;
      font-weight: bold;
      text-align: center;
      letter-spacing: 1px;
    }
  }
}

/* 上方按鈕 */
.top-buttons {
  // position: fixed;
  // top: 220px;
  /* 距離上方 */
  // left: 50%;
  // transform: translateX(-50%);
  width: 100%;
  /* 讓 space-between 有空間分開 */
  display: flex;
  justify-content: space-between;
  align-items: center;
  z-index: 100;
  color: #fff;
  padding: 0px 15px;
}

/* 圖片樣式 */
.btn {
  width: 100px;
  /* 可調整大小 */
  cursor: pointer;
  transition: transform 0.15s ease;
}

.sec01 {
  // width: 100%;
  // position: fixed;
  // bottom: 0px;
  // margin: 0 auto;

  position: fixed !important;
  left: 0;
  right: 0;
  bottom: 1px !important;
  /* 初始高度：概念上是 40vh，可依需求調 */
  height: 61vh;
  max-height: 100vh;
  // background: rgba(255, 255, 255, 0.92);
  // backdrop-filter: blur(12px);/
  // border-radius: 24px 24px 0 0;
  // box-shadow: 0 -8px 20px rgba(0, 0, 0, 0.25);
  // overflow: hidden;
  display: flex;
  flex-direction: column;
  transition: height 0.25s ease;


}

.size-6 {
  width: 24px;
  height: 24px;

  @media (width: 1080px) and (height: 1920px) and (orientation: portrait) {
    width: 40px;
    height: 40px;

  }
}

.text-main {
  color: var(--main-color)
}

.ticket-carousel {
  --c-border: #e5e7eb;
  --c-muted: #6b7280;
  --c-tag: #f3f4f6;
  --c-primary: #2563eb;
  --c-primary-ink: #fff;
  --c-badge: #11182710;
}

.ticket-swiper {
  padding: 6px 6px 26px;
}


/* Card */
.card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: 500px;
  /* 依你需求調整，固定高度 */
  // gap: 10px;
  padding: 10px;
  /* 圖片要貼邊，內文再給 padding */
  border: 1px solid #e5e7eb;
  border-radius: 14px;
  background: #fff;
  overflow: hidden;
  box-shadow: 0 1px 2px rgba(0, 0, 0, .04);

  @media (max-width: 767px) {
    height: 400px;

  }

  @media (width: 1080px) and (height: 1920px) and (orientation: portrait) {
    height: 600px;



  }
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.thumb {
  width: 100%;
  height: 140px;
  /* 可以依需求調整 */
  overflow: hidden;


}

.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.card-head,
.location,
.tags,
.desc,
.actions {
  padding: 5px 14px;
}

.card-head {
  margin-top: 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.title {
  font-size: 16px;
  font-weight: 700;
  line-height: 1.2;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;

  @media (width: 1080px) and (height: 1920px) and (orientation: portrait) {
    font-size: 24px;


  }
}

.score {
  font-size: 12px;
  font-weight: 600;
  padding: 4px 8px;
  border-radius: 999px;
  background: var(--c-badge);
}

.location {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--c-muted);
  font-size: 13px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;

  @media (width: 1080px) and (height: 1920px) and (orientation: portrait) {
    font-size: 18px;

  }
}

.i {
  width: 16px;
  height: 16px;
  flex: 0 0 16px;
}

.i-pin path {
  fill: currentColor;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tag {
  font-size: 12px;
  padding: 4px 8px;
  border-radius: 999px;
  background: var(--c-tag);

  @media (width: 1080px) and (height: 1920px) and (orientation: portrait) {
    font-size: 16px;

  }
}

.desc {
  position: relative;
  flex: 1;
  /* 填滿中間空間 */
}

.desc-inner {
  display: -webkit-box;
  -webkit-line-clamp: 8;
  -webkit-box-orient: vertical;
  overflow: hidden;
  color: #374151;
  font-size: 14px;
  line-height: 1.45;

  @media (max-width: 767px) {
    -webkit-line-clamp: 4;


  }

  @media (width: 1080px) and (height: 1920px) and (orientation: portrait) {
    font-size: 18px;
    -webkit-line-clamp: 6;

  }
}

/* 展開狀態：固定高度 + 可滾動 */
.desc-inner.is-expanded {
  -webkit-line-clamp: unset;
  max-height: 120px;
  /* 手機可讀的高度，想高一點可以 140 / 160px */
  overflow-y: auto;
}

.prewrap {
  white-space: pre-wrap;
  color: #374151;
  font-size: 14px;
  line-height: 1.45;

  @media (width: 1080px) and (height: 1920px) and (orientation: portrait) {
    font-size: 20px;

  }
}

.btn-text {
  appearance: none;
  border: none;
  background: none;
  padding: 4px 0;
  margin-top: 2px;
  color: var(--main-color);
  font-size: 13px;
  cursor: pointer;

  @media (width: 1080px) and (height: 1920px) and (orientation: portrait) {
    font-size: 20px;

  }
}

.actions {
  display: flex;
  gap: 15px;
  margin-top: 10px;

  @media (width: 1080px) and (height: 1920px) and (orientation: portrait) {
    font-size: 20px;

  }
}

.btn {
  border: 1px solid var(--c-border);
  padding: 8px 10px;
  border-radius: 10px;
  font-size: 14px;
  cursor: pointer;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.btn.ghost:hover {
  opacity: 0.5;
  transition: 0.3ms;
}

.btn.main {
  background: var(--main-color);
  color: var(--c-primary-ink);
  border-color: transparent;
}

.btn.primary:hover {
  filter: brightness(0.95);
}

/* Swiper arrows refine */
.swiper-button-prev,
.swiper-button-next {
  width: 28px;
  height: 28px;
  border-radius: 999px;
  background: #fff;
  border: 1px solid var(--c-border);
  box-shadow: 0 1px 2px rgba(0, 0, 0, .08);
  color: var(--main-color);
}

.swiper-button-prev:after,
.swiper-button-next:after {
  font-size: 14px;
  color: var(--main-color);
}


.swiper-pagination {
  // margin-top: 20px;
  // top:20px !important
  bottom: var(--swiper-pagination-bottom, -3px) !important
}

:deep(.swiper-pagination-bullet) {
  background: #9ca3af;
  opacity: .5;
}

:deep(.swiper-pagination-bullet-active) {
  background: var(--main-color);
  opacity: 1;
}

.swiper-pagination-bullet-active {
  background: var(--main-color);
  opacity: 1;
}

.submit img {
  width: 20px;

  /* 直式 1080×1920 */
  @media (width: 1080px) and (height: 1920px) and (orientation: portrait) {
    /* 這裡放直式大螢幕樣式 */
    width: 40px;
  }
}



/* 展開 / 收起按鈕 */
.toggle-desc {
  text-align: center;
  margin-top: 10px;
  border: none;
  background: none;
  padding: 0;
  font-size: 0.8rem;
  color: var(--main-color) !important;
  cursor: pointer;
  margin: 10px auto;
  font-weight: 900;
}

/* 展開時如果想要有 class 可用，現在高度直接在 JS 設 100vh */
.sec01.sheet-expanded {

  border-radius: 0;
  /* 或保留上方圓角，看你喜歡 */
}




/* handle */
.sheet-handle {
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: end;
  gap: 8px;
}

.sheet-handle-bar {
  width: 40px;
  height: 4px;
  border-radius: 999px;
  // background: rgba(0, 0, 0, 0.2);
}

.sheet-toggle-btn {
  color: var(--main-color) !important;
  border: none;
  background: transparent;
  padding: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.sheet-toggle-btn .i {
  color: var(--main-color);
  width: 18px;
  height: 18px;
}

.v {
  position: absolute;
  top: 100px;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: opacity .35s ease;
}

.on {
  opacity: 1;
  pointer-events: auto;
}

.off {
  opacity: 0;
  pointer-events: none;
}

.btn {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 10;
  width: 48px;
  // height: 48px;
  border: none;
  border-radius: 50%;
  background: rgba(0, 0, 0, .5);
  color: #fff;
  font-size: 18px;
  cursor: pointer;
}

.btn:hover {
  background: rgba(255, 255, 255, .25);
}

.speech-test-trigger {
  position: fixed;
  top: 30px;
  left: 16px;
  width: 33px;
  height: 33px;
  border-radius: 999px;
  border: none;
  background: #fff3cd;
  color: var(--main-color);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.speech-test-trigger .icon {
  width: 22px;
  height: 22px;
  color: var(--main-color);
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal {
  width: min(90vw, 420px);
  background: #ffffff;
  border-radius: 12px;
  padding: 18px 20px 16px;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.25);
}



.modal-title {
  font-size: 18px;
  font-weight: 600;
  margin-bottom: 8px;
}

.modal-desc {
  font-size: 13px;
  color: #555;
  margin-bottom: 12px;
}

.status {
  margin-bottom: 10px;
}

.status-badge {
  display: inline-block;
  font-size: 12px;
  padding: 4px 8px;
  border-radius: 999px;
}

.status-idle {
  background: #f1f3f5;
  color: #555;
}

.status-listening {
  background: #e3f2fd;
  color: #1565c0;
}

.status-success {
  background: #e6f4ea;
  color: #1e7e34;
}

.status-error {
  background: #fdecea;
  color: #b71c1c;
}

.result-box {
  border-radius: 8px;
  border: 1px solid #e0e0e0;
  padding: 8px 10px;
  margin-bottom: 12px;
}

.result-label {
  font-size: 12px;
  color: #777;
  margin-bottom: 4px;
}

.result-text {
  font-size: 14px;
  min-height: 22px;
}

.placeholder {
  color: #bbb;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.btn {
  border: none;
  border-radius: 6px;
  padding: 6px 12px;
  font-size: 10px;
  cursor: pointer;
  background: var(--main-color);
  color: #fff !important;
}

.btn[disabled] {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-secondary {
  background: #e5e7eb;
  color: #374151;
}

.toast {
  position: fixed;
  left: 50%;
  top: 24px;
  transform: translateX(-50%);
  padding: 10px 14px;
  border-radius: 999px;

  /* 主色淡化版本 */
  background: rgba(183, 100, 0, 0.18);

  color: #fff;
  /* 深一點的同色系文字 */
  font-size: 14px;
  line-height: 1;

  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);

  box-shadow:
    0 8px 24px rgba(183, 100, 0, 0.25);

  z-index: 9999;
}

/* transition */
.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(6px);
}
</style>