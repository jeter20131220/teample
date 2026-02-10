<template>
    <!-- 右下角的驚嘆號按鈕（你想放哪就放哪） -->
    <button type="button" class="speech-test-trigger" @click="openModal" title="測試語音辨識">
        <!-- 驚嘆號 SVG -->
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
            stroke-linecap="round" stroke-linejoin="round" class="icon">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="13" />
            <circle cx="12" cy="17" r="1" />
        </svg>
    </button>

    <!-- 彈跳視窗（簡易版 modal） -->
    <div v-if="showModal" class="modal-backdrop">
        <div class="modal">
            <h2 class="modal-title">語音辨識測試</h2>

            <p class="modal-desc">
                按下「開始測試」後，對著手機說一句話（例如：
                <strong>「測試測試」</strong>）。<br />
                如果下面能出現正確文字，代表 Web Speech 功能沒問題。
            </p>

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
                    <span v-if="transcript">{{ transcript }}</span>
                    <span v-else class="placeholder">（還沒有文字）</span>
                </div>
            </div>

            <div class="actions">
                <button type="button" class="btn" :disabled="!supported || status === 'listening'" @click="startTest">
                    {{ supported ? '開始測試' : '不支援語音辨識' }}
                </button>

                <button type="button" class="btn btn-secondary" @click="closeModal">
                    關閉
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'

const showModal = ref(false)
const supported = ref(false)
const status = ref('idle') // idle | listening | success | error
const transcript = ref('')

let recognition = null

onMounted(() => {
    if ('webkitSpeechRecognition' in window) {
        supported.value = true
        const SpeechRecognition = window.webkitSpeechRecognition
        recognition = new SpeechRecognition()
        recognition.continuous = false
        recognition.lang = 'zh-TW'
        recognition.interimResults = false
        recognition.maxAlternatives = 1

        recognition.onstart = () => {
            status.value = 'listening'
            transcript.value = ''
        }

        recognition.onend = () => {
            // 如果 listening 中就突然結束，且沒有結果 → 視為錯誤
            if (status.value === 'listening') {
                status.value = transcript.value ? 'success' : 'error'
            }
        }

        recognition.onerror = (e) => {
            console.warn('speech error:', e.error)
            status.value = 'error'
        }

        recognition.onresult = (event) => {
            // 這裡簡單拿第一個結果就好（測試用）
            const text = event.results[0][0].transcript
            transcript.value = text
            status.value = 'success'
        }
    } else {
        supported.value = false
    }
})

onBeforeUnmount(() => {
    if (recognition) {
        recognition.onstart = null
        recognition.onend = null
        recognition.onerror = null
        recognition.onresult = null
        recognition = null
    }
})

function openModal() {
    showModal.value = true
    status.value = 'idle'
    transcript.value = ''
}

function closeModal() {
    showModal.value = false
    // 可以視情況 reset 狀態
}

function startTest() {
    if (!recognition) return
    status.value = 'idle'
    transcript.value = ''

    try {
        recognition.start()
    } catch (e) {
        // 有時候 already started 會丟錯，保護一下
        console.warn('start error:', e)
        status.value = 'error'
    }
}
</script>

<style scoped>
.speech-test-trigger {
    position: fixed;
    bottom: 16px;
    right: 16px;
    width: 40px;
    height: 40px;
    border-radius: 999px;
    border: none;
    background: #fff3cd;
    color: #856404;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
}

.speech-test-trigger .icon {
    width: 22px;
    height: 22px;
}

/* Modal 基本樣式，可以換成你的 UI framework */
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
    font-size: 13px;
    cursor: pointer;
    background: #2563eb;
    color: white;
}

.btn[disabled] {
    opacity: 0.5;
    cursor: not-allowed;
}

.btn-secondary {
    background: #e5e7eb;
    color: #374151;
}
</style>
