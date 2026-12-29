"""Entry point when installed. Do not import from the working directory."""

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cursorforge.__main__ import main

main()
