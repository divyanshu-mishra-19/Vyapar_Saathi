#!/usr/bin/env bash

# ==============================================================================
# VyaparSaathi - Unified Startup Script
# Starts both the FastAPI Backend Engine and Next.js Frontend together.
# ==============================================================================

set -e

# Resolve script directory (repository root)
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

# Text styles and colors
BOLD='\033[1m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${BLUE}${BOLD}"
echo "  __     __                              ____              _   _     _ "
echo "  \ \   / /   _  __ _ _ __   __ _ _ __  / ___|  __ _  __ _| |_| |__ (_)"
echo "   \ \ / / | | |/ _\` | '_ \ / _\` | '__| \___ \ / _\` |/ _\` | __| '_ \| |"
echo "    \ V /| |_| | (_| | |_) | (_| | |     ___) | (_| | (_| | |_| | | | |"
echo "     \_/  \__, |\__,_| .__/ \__,_|_|    |____/ \__,_|\__,_|\__|_| |_|_|"
echo "          |___/      |_|                                               "
echo -e "${NC}"
echo -e "${CYAN} “Know who owes you, follow up on time, and see what cash is expected.”${NC}"
echo -e " ----------------------------------------------------------------------"

# 1. Check Node.js and dependencies
echo -e "\n${YELLOW}▶ Checking Node.js environment...${NC}"
if ! command -v node >/dev/null 2>&1; then
  echo -e "${RED}Error: Node.js is not installed. Please install Node.js 18+ to run the web frontend.${NC}"
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo -e "${YELLOW}Installing npm dependencies...${NC}"
  npm install
else
  echo -e "${GREEN}✓ Node dependencies present.${NC}"
fi

# 2. Check Python environment and AI Engine venv
echo -e "\n${YELLOW}▶ Checking Python AI Engine environment...${NC}"
PYTHON_BIN="python3"
if ! command -v "$PYTHON_BIN" >/dev/null 2>&1; then
  if command -v python >/dev/null 2>&1; then
    PYTHON_BIN="python"
  else
    echo -e "${RED}Error: Python 3 is not installed. Please install Python 3.10+ to run the AI engine.${NC}"
    exit 1
  fi
fi

VENV_DIR="$ROOT_DIR/services/ai-engine/.venv"
if [ ! -d "$VENV_DIR" ]; then
  echo -e "${YELLOW}Creating virtual environment at services/ai-engine/.venv...${NC}"
  "$PYTHON_BIN" -m venv "$VENV_DIR"
  echo -e "${YELLOW}Installing Python dependencies...${NC}"
  "$VENV_DIR/bin/pip" install --upgrade pip
  "$VENV_DIR/bin/pip" install -r "$ROOT_DIR/services/ai-engine/requirements.txt"
fi

echo -e "${GREEN}✓ Python virtual environment ready.${NC}"

# 3. Clean up any existing processes on ports 8000 and 3000
echo -e "\n${YELLOW}▶ Checking ports 8000 (Backend) and 3000 (Frontend)...${NC}"
kill_port() {
  local port=$1
  local pids=$(lsof -ti :$port 2>/dev/null || true)
  if [ -n "$pids" ]; then
    echo -e "${YELLOW}  Freeing port $port (Killing PID: $pids)...${NC}"
    kill -9 $pids 2>/dev/null || true
    sleep 0.5
  fi
}

kill_port 8000
kill_port 3000

# 4. Traps for graceful shutdown
API_PID=0
WEB_PID=0

cleanup() {
  echo -e "\n\n${YELLOW}Shutting down VyaparSaathi services...${NC}"
  if [ "$API_PID" -ne 0 ] && kill -0 "$API_PID" 2>/dev/null; then
    kill "$API_PID" 2>/dev/null || true
  fi
  if [ "$WEB_PID" -ne 0 ] && kill -0 "$WEB_PID" 2>/dev/null; then
    kill "$WEB_PID" 2>/dev/null || true
  fi
  # Safety cleanup for any spawned children
  kill_port 8000
  kill_port 3000
  echo -e "${GREEN}✓ All services stopped safely. Bye!${NC}"
  exit 0
}

trap cleanup SIGINT SIGTERM EXIT

# 5. Start FastAPI Backend Engine
echo -e "\n${CYAN}▶ Launching FastAPI Backend on http://localhost:8000...${NC}"
cd "$ROOT_DIR/services/ai-engine"
"$VENV_DIR/bin/uvicorn" main:socket_app --host 0.0.0.0 --port 8000 --reload &
API_PID=$!
cd "$ROOT_DIR"

# Wait a brief moment to let backend initialize
sleep 2

# 6. Start Next.js Frontend
echo -e "${CYAN}▶ Launching Next.js Web App on http://localhost:3000...${NC}"
cd "$ROOT_DIR/apps/web"
npm run dev -- -p 3000 &
WEB_PID=$!
cd "$ROOT_DIR"

# Wait for both services to be ready
echo -e "\n${GREEN}${BOLD}======================================================================${NC}"
echo -e "${GREEN}${BOLD}  VyaparSaathi is up and running!${NC}"
echo -e "${GREEN}${BOLD}======================================================================${NC}"
echo -e "  ${BOLD}🌐 Web Dashboard:${NC}       ${BLUE}http://localhost:3000/dashboard${NC}"
echo -e "  ${BOLD}📋 Invoices & Ledger:${NC}   ${BLUE}http://localhost:3000/invoices${NC}"
echo -e "  ${BOLD}🏦 Payment Matching:${NC}    ${BLUE}http://localhost:3000/invoices/matching${NC}"
echo -e "  ${BOLD}📅 Cash Calendar:${NC}       ${BLUE}http://localhost:3000/forecast${NC}"
echo -e "  ${BOLD}⚙️  Backend API & Docs:${NC}  ${BLUE}http://localhost:8000/docs${NC}"
echo -e "  ${BOLD}🔌 API Health Check:${NC}   ${BLUE}http://localhost:8000/health${NC}"
echo -e "${GREEN}======================================================================${NC}"
echo -e "${YELLOW}Press [Ctrl+C] anytime to stop all servers.${NC}\n"

# Keep the script running to stream logs and manage background jobs
wait "$API_PID" "$WEB_PID"
