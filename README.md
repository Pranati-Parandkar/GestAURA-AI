# GestAURA-AI

**Move Naturally. Control Everything.**

An AI-powered touchless desktop control system that uses real-time hand gesture recognition to interact with Windows applications without a physical mouse or keyboard.

## 🚀 Overview

GestAURA-AI aims to make desktop interaction more intuitive and accessible by translating hand gestures captured through a webcam into computer actions.

The project combines computer vision, gesture recognition, Python-based desktop automation, and a React dashboard.

## ✨ Features

- Real-time hand tracking using a webcam.
- Gesture-based desktop interaction.
- Mouse and scrolling control.
- Python backend for Windows automation.
- WebSocket communication between frontend and backend.
- Interactive React dashboard for monitoring and configuration.

## 🛠️ Technologies Used

- React
- TypeScript
- Vite
- Python
- OpenCV
- MediaPipe
- PyAutoGUI
- WebSockets

## ⚙️ Run Locally

### Prerequisites

- Node.js
- Python 3.12
- Webcam

### 1. Clone the repository

```bash
git clone https://github.com/Pranati-Parandkar/GestAURA-AI.git
cd GestAURA-AI
```

### 2. Set up the Python backend

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Start the backend:

```bash
python gestureflow_server.py
```

### 3. Set up the frontend

Open another terminal:

```bash
npm install
npm run dev
```

Open the local URL displayed in the terminal.

## 🧠 Project Architecture

1. Webcam captures hand movements.
2. MediaPipe detects hand landmarks.
3. Gesture recognition interprets hand movements.
4. Python processes the corresponding desktop commands.
5. PyAutoGUI performs supported Windows actions.
6. WebSockets connect the Python backend with the React dashboard.

## 🔮 Future Enhancements

- Custom deep learning-based gesture classification.
- Personalized gesture training.
- Adaptive gesture recognition.
- Expanded desktop application support.
- Voice and gesture-based interaction.

## 👩‍💻 Author

**Pranati Parandkar**

GitHub: [Pranati-Parandkar](https://github.com/Pranati-Parandkar)

---

*GestAURA-AI — Bringing touchless interaction to desktop computing.*