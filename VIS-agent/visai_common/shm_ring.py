import numpy as np
from multiprocessing import shared_memory
import inspect
import os
import zlib


def _shared_memory(name, *, create, size=None, track=True):
    """Open shared memory with explicit tracker ownership when supported.

    Python 3.13 added ``track``. Inference and publisher processes attach to a
    block owned by capture; allowing each independent process to track it lets
    that process unlink the block when it exits. Keep attachers out of the
    resource tracker and let the creating capture process own its lifecycle.
    """
    kwargs = {"name": name, "create": create}
    if size is not None:
        kwargs["size"] = size
    if "track" in inspect.signature(shared_memory.SharedMemory).parameters:
        kwargs["track"] = track
    return shared_memory.SharedMemory(**kwargs)

class ShmRing:
    """
    Fixed-size ring of frames in a single shared memory block.
    Robust to previous runs: if the block already exists, reuse it when compatible,
    otherwise unlink and recreate with the expected size.
    """
    def __init__(self, name: str, slots: int, shape: tuple[int,int,int], dtype=np.uint8, create: bool = False):
        self.name = name
        self.slots = int(slots)
        self.shape = tuple(shape)
        self.dtype = np.dtype(dtype)

        item_bytes = int(np.prod(self.shape)) * self.dtype.itemsize
        expected_size = item_bytes * self.slots

        if create:
            try:
                # Try to create fresh
                self.shm = _shared_memory(
                    name, create=True, size=expected_size, track=True
                )
            except FileExistsError:
                # Already exists: try to attach
                try:
                    existing = _shared_memory(name, create=False, track=False)
                    if existing.size != expected_size:
                        # Incompatible size -> replace
                        existing.close()
                        try:
                            existing.unlink()
                        except FileNotFoundError:
                            pass
                        # Now create new with correct size
                        self.shm = _shared_memory(
                            name, create=True, size=expected_size, track=True
                        )
                    else:
                        # Reuse compatible block
                        self.shm = existing
                except FileNotFoundError:
                    # Race: disappeared between exists & attach; create again
                    self.shm = _shared_memory(
                        name, create=True, size=expected_size, track=True
                    )
        else:
            # Attach only. The creator owns cleanup; worker processes must not
            # unlink a segment when their independent Python tracker exits.
            self.shm = _shared_memory(name, create=False, track=False)

        # Map buffer (slots, H, W, C)
        self.buf = np.ndarray((self.slots,) + self.shape, dtype=self.dtype, buffer=self.shm.buf)

    def write(self, slot: int, arr: np.ndarray):
        slot = int(slot)
        self.buf[slot][:] = arr
        if os.getenv("SHM_VERIFY_EVERY_WRITE", "0") == "1":
            a = zlib.crc32(arr.tobytes()) & 0xFFFFFFFF
            b = zlib.crc32(self.buf[slot].tobytes()) & 0xFFFFFFFF
            if a != b:
                print(f"[SHM_VERIFY] mismatch slot={slot} {a:08x}!={b:08x}")

    def read(self, slot: int) -> np.ndarray:
        return self.buf[int(slot)].copy()

    def read_view(self, slot: int) -> np.ndarray:
        return self.buf[int(slot)]
    def close(self):
        self.shm.close()

    def unlink(self):
        # Safe even if someone else is still attached; the block is removed once last handle closes.
        try:
            self.shm.unlink()
        except FileNotFoundError:
            pass
