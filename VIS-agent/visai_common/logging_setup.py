from loguru import logger
import os

def setup_logger(role: str, suffix: str = ""):
    os.makedirs("logs", exist_ok=True)
    name = f"{role}{('_' + suffix) if suffix else ''}"
    path = f"logs/{name}.log"
    logger.remove()
    logger.add(path, rotation="10 MB", retention="7 days", enqueue=True, backtrace=False, diagnose=False)
    logger.add(lambda msg: print(msg, end=""))
    return logger
