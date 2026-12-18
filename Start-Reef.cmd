@echo off
setlocal
pushd "%~dp0" || exit /b 1
title THE REEF
echo.
echo    THE REEF   /   Reef Shark
echo.
echo    1   Preview using Python - no AI or microphone
echo    2   Preview with local Dolphin dictation
echo    3   Live OpenJarvis chat with Dolphin dictation
echo    4   Live OpenJarvis chat without microphone
echo    5   ChatGPT plan with Dolphin and Cuttlefish
echo    6   ChatGPT plan with Cuttlefish (no microphone)
echo    Q   Exit
echo.
echo    Modes 2-6 use uv and may download packages. Dictation may
echo    download the Whisper model when you finish your first recording.
echo    In live mode, sent text goes to your configured provider.
echo.
choice /C 123456Q /N /M "Choose a mode [1-6, Q] "
if errorlevel 255 goto failed
if errorlevel 7 goto done
if errorlevel 6 goto chatgpt
if errorlevel 5 goto chatgptvoice
if errorlevel 4 goto live
if errorlevel 3 goto livevoice
if errorlevel 2 goto voice
if not errorlevel 1 goto done
where.exe py >nul 2>nul
if errorlevel 1 goto python
py -3 -m reef.desktop
goto check
:python
python -m reef.desktop
goto check
:voice
uv run --extra speech python -m reef.desktop --voice
goto check
:livevoice
uv run --extra speech python -m reef.desktop --live --voice
goto check
:live
uv run python -m reef.desktop --live
goto check
:chatgptvoice
uv run --extra speech --with "PyJWT[crypto]" --with pywin32 --with pillow python -m reef.desktop --chatgpt --voice
goto check
:chatgpt
uv run --no-project --with "PyJWT[crypto]" --with pywin32 --with pillow python -m reef.desktop --chatgpt
goto check
:check
if not errorlevel 1 goto done
:failed
echo.
echo    Check THE_REEF.md for Python, uv and model setup.
pause
:done
popd
endlocal
