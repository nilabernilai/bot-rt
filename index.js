const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion
} = require("@whiskeysockets/baileys")

const P = require("pino")
const axios = require("axios")
const fs = require("fs")
const qrcode = require("qrcode-terminal")

// ===== CONFIG =====
const OWNER = ["628224466928262"] // ganti nomor kamu
const GROQ_API_KEY = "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" 

// ===== DATABASE =====
const dbFile = "./db.json"
let db = fs.existsSync(dbFile)
  ? JSON.parse(fs.readFileSync(dbFile))
  : { kas: [], arisan: [] }

function saveDB() {
  fs.writeFileSync(dbFile, JSON.stringify(db, null, 2))
}

// ===== AI =====
async function tanyaAI(prompt) {
  try {
    const res = await axios.post(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        model: "llama3-8b-8192",
        messages: [{ role: "user", content: prompt }]
      },
      {
        headers: {
          Authorization: `Bearer ${GROQ_API_KEY}`
        }
      }
    )
    return res.data.choices[0].message.content
  } catch (e) {
    return "❌ AI error"
  }
}

// ===== JIMPITAN =====
const hariMap = ["Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"]
const tim = ["A","B","C","D"]

function getHariIni() {
  const now = new Date()
  const hari = now.getDay()

  if (hari !== 2 && hari !== 5) return null

  const mingguKe = Math.floor(now.getDate() / 7)
  const indexTim = mingguKe % 4

  return {
    hari: hariMap[hari],
    tim: tim[indexTim]
  }
}

// ===== START BOT =====
async function startBot() {

  const { state, saveCreds } = await useMultiFileAuthState("./session")
  const { version } = await fetchLatestBaileysVersion()

  const sock = makeWASocket({
    version,
    logger: P({ level: "silent" }),
    auth: state
  })

  // ===== QR & CONNECTION =====
  sock.ev.on("connection.update", ({ connection, lastDisconnect, qr }) => {

    if (qr) {
      console.log("📲 Scan QR ini:")
      qrcode.generate(qr, { small: true })
    }

    if (connection === "open") {
      console.log("✅ Bot terhubung")
    }

    if (connection === "close") {
      const shouldReconnect =
        lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut

      console.log("❌ Disconnect, reconnect:", shouldReconnect)
      if (shouldReconnect) startBot()
    }
  })

  sock.ev.on("creds.update", saveCreds)

  // ===== HANDLE MESSAGE =====
  sock.ev.on("messages.upsert", async ({ messages }) => {
    const msg = messages[0]
    if (!msg.message) return
const from = msg.key.remoteJid
if (from.endsWith("@g.us")) {
  console.log("📢 GROUP ID:", from)
}
    const sender = msg.key.participant || from
    const isOwner = OWNER.includes(sender)

    const body =
      msg.message.conversation ||
      msg.message.extendedTextMessage?.text ||
      ""

    console.log("📩", body)

    try {

      // ===== MENU =====
      if (body === "!menu") {
        return sock.sendMessage(from, {
          text: `
📋 MENU BOT RT

!jimpitan
!kas tambah keterangan-jumlah
!kas lihat

!arisan tambah nama-tanggal
!arisan lihat

!ai pertanyaan
!gambar
!reset
          `
        })
      }

      // ===== JIMPITAN =====
      if (body === "!jimpitan") {
        const data = getHariIni()

        if (!data) {
          return sock.sendMessage(from, {
            text: "❌ Tidak ada jimpitan hari ini"
          })
        }

        return sock.sendMessage(from, {
          text: `
🚨 JIMPITAN MALAM INI

Hari: ${data.hari}
Jam: 22:00 - 00:00
Tim: ${data.tim}
          `
        })
      }

      // ===== KAS =====
      if (body.startsWith("!kas tambah")) {
        db.kas.push(body.replace("!kas tambah ", ""))
        saveDB()
        return sock.sendMessage(from, { text: "✅ Kas ditambahkan" })
      }

      if (body === "!kas lihat") {
        return sock.sendMessage(from, {
          text: db.kas.map((v,i)=>`${i+1}. ${v}`).join("\n") || "Kosong"
        })
      }

      // ===== ARISAN =====
      if (body.startsWith("!arisan tambah")) {
        db.arisan.push(body.replace("!arisan tambah ", ""))
        saveDB()
        return sock.sendMessage(from, { text: "✅ Arisan ditambahkan" })
      }

      if (body === "!arisan lihat") {
        return sock.sendMessage(from, {
          text: db.arisan.map((v,i)=>`${i+1}. ${v}`).join("\n") || "Kosong"
        })
      }

      // ===== AI =====
      if (body.startsWith("!ai")) {
        const res = await tanyaAI(body.replace("!ai ", ""))
        return sock.sendMessage(from, { text: res })
      }

      // ===== GAMBAR =====
      if (body === "!gambar") {
        return sock.sendMessage(from, {
          image: { url: "https://picsum.photos/500" },
          caption: "📸 Random"
        })
      }

      // ===== RESET =====
      if (body === "!reset") {
        if (!isOwner) return
        db.kas = []
        db.arisan = []
        saveDB()
        return sock.sendMessage(from, { text: "🔥 Data direset" })
      }

    } catch (err) {
      console.log("❌ Error:", err)
    }
  })

  // ===== AUTO REMINDER =====
  setInterval(async () => {
    const now = new Date()
    const jam = now.getHours()
    const menit = now.getMinutes()

    if (jam === 21 && menit === 30) {
      const data = getHariIni()
      if (!data) return

      await sock.sendMessage("6282257879778-1521946125@g.us", {
        text: `
🔔 PENGINGAT JIMPITAN

Hari: ${data.hari}
Jam: 22:00 - 00:00
Tim: ${data.tim}
        `
      })
    }
  }, 60000)
}

startBot()
