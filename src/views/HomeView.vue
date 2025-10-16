<script setup>
import { ref, reactive, onMounted, watch, nextTick } from "vue";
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
// import { Swiper, SwiperSlide } from "swiper/vue";
// import { Navigation, Autoplay } from "swiper/modules";
// import "swiper/css";
// import "swiper/css/navigation";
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

onMounted(() => {
  // 取得當前路由參數
  routeParam.value = route.path.replace("/", "");
  console.log("網址參數", routeParam.value);
  window.addEventListener("resize", handleResize);
});

const userMessage = ref("");
// let modules = [Navigation, Autoplay]; // Swiper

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

// function getuid(){
//   const apiKey = 'LQ2mRIJZqPsORaYGqrOk00UxkbKc3zaQXBAAHcEU'; // 替換為你的 API key
// const accessToken = 'UIW8sysbdGV2GcrJccoWhbtLvhgbPKYNLTU0YFWm'; // 替換為你的 access token
//   const offset = 0;
// const limit = 30;
// const startAt = '1970-01-01'; // 設置為字串格式的開始日期
// const endAt = '2024-09-08';
//   const response =  axios.get('https://caigunn-api.ap-mic.com/api/external/chatbot/uids', {
//       params: {
//         offset: offset,
//         limit: limit,
//         start_at: startAt,
//         end_at: endAt
//       },
//       headers: {
//         'api-key': apiKey,
//         'caigunn-access-token': accessToken
//       }
//     });
//     console.log(response)
// }

// getuid();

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

  let url = `https://cmm.ai:8077/chat?message=${userMessage.value}`;

  try {
    const response = await axios.post(url, questionList.value);
    console.log("response", response);
    console.log("回覆：", response.data.message);

    videoLoading.value = true;


    if (response.status === 200) {
      console.log("response", response);
      userMessage.value = "";

      // handleTTS(response.data.message);
      // 暫停當前音訊

      // 回傳影片
      if (response.data.Answer !== "line_oa" && response.data.video_cache) {
        if (response.data.video_cache !== "") {
          videoLoading.value = false;
          videoSrc.value = `https://cmm.ai/` + response.data.video_cache;
        }

        // 暫停當前音訊
        if (currentAudio.value) {
          currentAudio.value.pause();
          currentAudio.value.currentTime = 0;
          currentAudio.value = null;
        }

        setTimeout(() => {
          isVideoPause.value = true;
          videoPlay();
        }, 500);
      } else if (response.data.message !== "line_oa") {
        handleTTS(response.data.message); // 取得語音回覆
      }
      setTimeout(() => {
        messages.value.push({
          label: "text",
          author: "ai",
          body: hyperlinkMessage,
          // body: response.data.message,
        });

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

function getLang() {
  let lang = localStorage.getItem("lang");
  let langVal = "";

  switch (lang) {
    case "zh-tw":
      langVal = "ch";
      break;
    case "en-us":
      langVal = "en";
      break;

    default:
      break;
  }

  return langVal;
}

let showAd = ref(false);

// 取得廣告
async function setAd() {
  let lang = getLang();
  console.log("lang", lang);
  let url = `https://cmm.ai:9101/ad?language=${lang}`;

  try {
    const response = await axios.get(url);
    console.log("Ad response", response);

    ad.value = response.data.data.body;
    console.log("Ad", ad.value);
  } catch (error) {
    console.log("error", error);
  }
}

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

function chooseLang(lang) {
  console.log("選擇語言：", lang);
  selectLang.value = lang;
  isLanguagePage.value = false;
  locale.value = lang; // i18n locale
  localStorage.setItem("lang", lang);
  console.log("這裡面有什麼", messages.value);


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
    showAd.value = true;
    videoPlay();
  }, 500);
}

// 動態引入視頻文件
const videoSources = ref([]); // 開場白影片(中)
const videoSourcesEn = ref([]); // 開場白影片(英)
const videoMuteSources = ref([]); // 點頭影片(靜音)
const videoSpeakSources = ref([]); // 動嘴型影片

const loadVideoSources = async () => {
  videoSources.value = [new URL('@/assets/img/video2.mp4', import.meta.url).href];


  videoSourcesEn.value = [""];
  videoMuteSources.value = [new URL('@/assets/img/video2.mp4', import.meta.url).href];
  // videoSpeakSources.value = ["https://cmm.ai/chatbot/video/speak.mp4"];
  videoSpeakSources.value = [new URL('@/assets/img/speak_s.mp4', import.meta.url).href];
};

let videoSrc = ref("");
let hideAnchorPrologue = ref(false); // 顯示開場白 or 點頭影片
let videoIndex = ref(null); // 影片編號

// 計算使用次數
async function handleClick() {
  let url = "https://cmm.ai:9101/click";
  try {
    const response = await axios.get(url);
    console.log("Click", response);
  } catch (error) {
    console.log("error", error);
  }
}

let langList = reactive([
  {
    lang: "中文",
    value: "zh-tw",
  },
  // {
  //   lang: "English",
  //   value: "en-us",
  // },
  // {
  //   lang: "日本語",
  //   value: "ja-jp",
  // },
  // {
  //   lang: "한국어",
  //   value: "ko-kr",
  // },
]);

function getImageUrl(name) {
  return new URL(`../assets/img/icon/${name}`, import.meta.url).href;
}

let showAnchor = ref(false); // AI 主播影片
let currentAudio = ref(null); // 當前音訊
let audioDuration = ref(null); // 音訊秒數

// 文字轉語音 (TTS)
async function handleTTS(message) {
  console.log("handleTTS", message);

  let audioLang; // 音訊語言
  let lang = localStorage.getItem("lang");
  console.log("lang", lang);

  switch (lang) {
    case "zh-tw":
      audioLang = "cmn-TW";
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
  let url = ``;

  const formData = new FormData();
  formData.append("text", message);

  try {
    const response = await axios.post(url, formData, { responseType: "blob" });
    console.log("TTS response", response);

    const blob = new Blob([response.data], { type: "audio/mp3" });
    const audioUrl = URL.createObjectURL(blob);
    console.log("audioUrl", audioUrl);
    cutVideo(audioUrl); // 剪接影片
    // 取得 mp3 音訊秒數
    // audio.addEventListener("loadedmetadata", function () {
    //   audioDuration.value = audio.duration;
    //   cutVideo();
    // });
    // 暫停當前音訊
    // if (currentAudio.value) {
    //   currentAudio.value.pause();
    //   currentAudio.value.currentTime = 0;
    // }

    // 播放音檔
  } catch (error) {
    console.log("error", error);
  }
}

let videoLoading = ref(false);
let isAudioPlaying = ref(false); // 音訊播放狀態

// 取得語音回覆 mp4
async function cutVideo(audioUrl) {
  videoSrc.value = videoSpeakSources.value;
  video.value.loop = true; // 開啟循環播放

  video.value.load(); // 重新讀取影片
  video.value.play(); // 播放影片

  // 暫停當前音訊
  if (currentAudio.value) {
    currentAudio.value.pause();
    currentAudio.value.currentTime = 0;
  }

  // 播放音檔
  currentAudio.value = new Audio(audioUrl);
  setTimeout(() => {
    currentAudio.value.play(); // 播放音訊
    isVideoPause.value = true;
  }, 1000);
  videoLoading.value = false;

  console.log("isVideoPause.value", isVideoPause.value);

  // 監聽音訊播放結束
  currentAudio.value.addEventListener("ended", onAudioEnded);
  // 監聽音訊播放狀態
  currentAudio.value.addEventListener("play", onAudioPlay);
  currentAudio.value.addEventListener("pause", onAudioPause);
}

// // 取得語音回覆 mp4
// async function cutVideo(audioUrl) {
//   videoSrc.value = videoSpeakSources.value[videoIndex.value - 1];
//   video.value.load(); // 重新讀取影片

//   // 影片和音訊加載完成後播放
//   video.value.oncanplay = () => {
//     setTimeout(() => {

//       if(currentAudio.value){

//       video.value.play(); // 播放影片
//       currentAudio.value.currentTime = 0; // 重置時間
//       currentAudio.value = new Audio(audioUrl);

//       setTimeout(() => {
//         currentAudio.value.play(); // 播放音訊
//         isVideoPause.value = true;
//        }, 1000);

//       videoLoading.value = false;
//       // 監聽音訊播放結束
//       currentAudio.value.addEventListener("ended", onAudioEnded);
//       // 監聽音訊播放狀態
//       currentAudio.value.addEventListener("play", onAudioPlay);
//       currentAudio.value.addEventListener("pause", onAudioPause);
//       }

//     }, 1000);
//   };
// }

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

let videoCacheData = ref({});

async function getVideoCache(messages) {
  // let url = `https://cmm.ai:9999/video_cache?client_message=${messages}`;

  let url = `https://cmm.ai:9999/video_cache?client_message=${messages}&language=ch`;

  try {
    const response = await axios.post(url);
    console.log("response_cache", response);
    console.log("response.status", response.status);
    if (response.data.state === 200) {
      videoCacheData.value = response.data.message[0];
      console.log("videoCacheData.value", videoCacheData.value);
      return true;
    } else {
      return false;
    }
  } catch (error) {
    console.log("error", error);
  }
}

// 播放 Video Cache
function handleVideoCache() {
  console.log("播放 Video Cache", videoCacheData.value);
  // AI 客服回傳訊息
  messages.value.push({
    label: "text",
    author: "ai",
    body: videoCacheData.value.answer,
  });

  if (videoCacheData.value.video_url === null) {
    handleTTS(videoCacheData.value.answer);
    return;
  }
  // 播放 Cache 影片
  videoSrc.value = `https://cmm.ai:9999${videoCacheData.value.video_url}`;
  video.value.loop = false;
  video.value.load();

  // 清空音訊
  if (currentAudio.value) {
    currentAudio.value.pause();
    currentAudio.value.currentTime = 0;
    currentAudio.value = null;
  }

  video.value.play();

  isVideoPause.value = true;

  setTimeout(() => {
    videoLoading.value = false;
  }, 1000);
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

// 回傳未收錄問題
async function messageNotInCache(question, answer) {
  let url = `https://cmm.ai:9999/message_not_in_cache?question=${question}&answer=${answer}&client_id=0`;

  try {
    const response = await axios.post(url);
    console.log("messageNotInCache response", response);
  } catch (error) {
    console.log("error", error);
  }
}

// 儲存問答 Log
async function messageSave(question, answer) {
  let url = "https://cmm.ai:9999/message_save";

  let parameters = {
    question: question,
    answer: answer,
    // data_list: data.length ? JSON.stringify(data) : "[]",
  };

  // console.log("messageSave", parameters);

  try {
    const response = await axios.post(url, parameters);
    console.log("response", response);
  } catch (error) {
    console.log("error", error);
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
      <div class="video-content">
        <video ref="video" preload playsinline @ended="onVideoEnded">
          <source :src="videoSrc" type="video/mp4" />
          <!-- <source src="../assets/video/start_1.mp4" type="video/mp4" /> -->
          Your browser does not support the video tag.
        </video>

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

        <!-- <div class="control-item">
          <div class="d-flex flex-column align-center">
            <audio v-if="audioURL" :src="audioURL" controls></audio>
         
            <p v-if="!isRecording" class="mb-3">
              {{ t("tap_to_record") }}
            </p>
            <p v-else class="mb-3">聆聽中 {{ recordTime }} 秒</p>
        
            <v-btn v-if="!isRecording" @click="recStart" icon="mdi-circle" class="rec-btn" :disabled="videoLoading">
              <v-icon icon="mdi-circle" color="red" size="large"></v-icon>
            </v-btn>
            <v-btn v-else @click="recStop" icon="mdi-circle" color="success" class="rec-btn">
              <v-icon icon="mdi-square" size="large"></v-icon>
            </v-btn>
          </div>
        </div> -->
      </div>

      <div class="chat-content">

        <section ref="chatArea" class="chat-area" :class="{ 'area-open': isRotate, 'hide-menu': hideMenu }" :style="{
          paddingBottom: !hideMenu ? menuHeight + 20 + 'px' : '70px',
        }">
          <div v-for="message in messages" class="message-content">
            <p v-if="message.label === 'text'" class="message animate__animated" :class="{
              'message-out': message.author === 'user',
              'message-in': message.author !== 'user',
              animate__fadeInRight: message.author === 'user',
              animate__fadeInLeft: message.author !== 'user',
            }" v-html="message.body"></p>

       
          </div>

        </section>

        <!-- 底部選單 -->
        <div ref="menu" class="menu">
          <div class="d-flex align-center position-relative">
            <div class="w-100 d-flex align-center justify-center">


              <!-- 對話輸入框 -->
              <form @submit.prevent="sendMessage()" class="chat-inputs" :class="{ 'd-none': !showInput }">
                <input v-model="userMessage" type="text" placeholder="請 輸 入 訊 息..." />
                <button type="submit" class="submit">
                  <img width="30" src="../assets/img/right.png" alt="" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  </main>

</template>


<style scoped lang="scss">
main {
  height: 100vh;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  background-color: #0009;
  background-blend-mode: multiply;
  background-image: url("@/assets/img/banner2.png");
  background-size: cover;
  background-position: center center;
  overflow: hidden;
  border-radius: 10px 10px 0 0;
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
    height: 60px;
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
  display: flex;
  flex-direction: column;

  .main-btn {
    margin-bottom: 40px;

    &:last-child {
      margin-bottom: 0;
    }
  }
}

.main-containar {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow-x: hidden;

  .video-content {
    height: 100vh;
    display: flex;
    justify-content: center;
    transform: scale(1);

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
      width: 100%;
      height: 100%;
      position: fixed;
      top: 55px;
      left: 0;
      right: 0;
      z-index: 10;

      @media (min-width: 1441px) {
        width: 54%;
      }

      @media (min-width: 1281px) and (max-width: 1440px) {
        width: 54%;
      }

      @media (min-width: 1025px) and (max-width: 1280px) {
        width: 50%;
      }

      @media (max-width: 575px) {
        top: 0px;
      }

      @media (max-width: 375px) {
        // top: 40px;
      }
    }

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

      img {
        width: 25px;
        filter: invert(100%) sepia(0%) saturate(0%) hue-rotate(93deg) brightness(103%) contrast(103%);

        @media (min-width: 1440px) {
          width: 40px;
        }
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

  .chat-content {
    position: fixed;
    /* 或 absolute，看你要隨卷動還是固定 */
    bottom: 20px;
    /* 固定在下方，可依需要改 top: 50px; 等 */
    left: 50%;
    transform: translateX(-50%);
    width: 90%;
    height: 47vh;
    margin-top: 0;
    z-index: 100;
    border-radius: 10px 10px 0 0;
    letter-spacing: 1px;
    background: rgba(255, 255, 255, 0.6);
    /* 半透明白背景，可改顏色 */
    backdrop-filter: blur(2px);
    /* 毛玻璃效果 */
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
    /* 陰影讓層次更明顯 */
    /* 四角內凹形狀 */
    /* 只切 top-left & top-right 內凹 */
    -webkit-mask:
      radial-gradient(circle 20px at 0 0, transparent 98%, black) top left,
      radial-gradient(circle 20px at 100% 0, transparent 98%, black) top right,
      linear-gradient(black, black) bottom;
    -webkit-mask-size: 51% 53%, 50% 53%, 100% 50%;
    -webkit-mask-repeat: no-repeat;



    @media (min-width: 1440px) {
      margin-top: -20px;
      position: fixed;
      top: 100px;
      width: 30%;
      right: 10%;
      height: 80vh;
    }

    @media (min-width: 1281px) and (max-width: 1440px) {
      margin-top: -20px;
      position: fixed;
      top: 100px;
      width: 30%;
      right: 10%;
      height: 80vh;
    }

    @media (min-width: 1025px) and (max-width: 1280px) {
      margin-top: -20px;
      position: fixed;
      top: 100px;
      width: 30%;
      right: 10%;
      height: 80vh;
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
      height: 40vh;
      padding: 0 1em 2em;
      overflow-x: hidden;
      overflow-y: auto;
      transition: all 0.3s;

      @media (min-width: 1440px) {
        height: 80vh;
      }

      @media (min-width: 1281px) and (max-width: 1440px) {
        height: 75vh;
      }

      @media (min-width: 1025px) and (max-width: 1280px) {
        height: 75vh;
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
  position: relative;
  z-index: 300;
  left: 0;
  bottom: 0px;
  right: 0;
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
</style>
