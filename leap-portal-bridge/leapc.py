"""LeapC 的最小 ctypes 绑定：只做「连上追踪服务，读手掌姿态」。

Hyperion 安装后会在 C:\\Program Files\\Ultraleap\\LeapSDK 下放 LeapC.dll，
本模块直接从那里加载，不需要 pip 安装任何东西。
"""

import ctypes as C
import math
import os
import sys

DLL_PATHS = [
    r"C:\Program Files\Ultraleap\LeapSDK\lib\x64\LeapC.dll",
    r"C:\Program Files\Ultraleap\LeapSDK\leapc_cffi\LeapC.dll",
]

# eLeapEventType 里我们关心的两个值（见 LeapC.h）
EVENT_CONNECTION = 0x0001
EVENT_CONNECTION_LOST = 0x0002
EVENT_DEVICE = 0x0003
EVENT_TRACKING = 0x0100

RS_SUCCESS = 0x00000000
RS_TIMEOUT = 0xE2010004


class LEAP_VECTOR(C.Structure):
    _pack_ = 1
    _fields_ = [("x", C.c_float), ("y", C.c_float), ("z", C.c_float)]


class LEAP_QUATERNION(C.Structure):
    _pack_ = 1
    _fields_ = [
        ("x", C.c_float),
        ("y", C.c_float),
        ("z", C.c_float),
        ("w", C.c_float),
    ]


class LEAP_BONE(C.Structure):
    _pack_ = 1
    _fields_ = [
        ("prev_joint", LEAP_VECTOR),
        ("next_joint", LEAP_VECTOR),
        ("width", C.c_float),
        ("rotation", LEAP_QUATERNION),
    ]


class LEAP_DIGIT(C.Structure):
    _pack_ = 1
    _fields_ = [
        ("finger_id", C.c_int32),
        ("bones", LEAP_BONE * 4),
        ("is_extended", C.c_uint32),
    ]


class LEAP_PALM(C.Structure):
    _pack_ = 1
    _fields_ = [
        ("position", LEAP_VECTOR),
        ("stabilized_position", LEAP_VECTOR),
        ("velocity", LEAP_VECTOR),
        ("normal", LEAP_VECTOR),
        ("width", C.c_float),
        ("direction", LEAP_VECTOR),
        ("orientation", LEAP_QUATERNION),
    ]


class LEAP_HAND(C.Structure):
    _pack_ = 1
    _fields_ = [
        ("id", C.c_uint32),
        ("flags", C.c_uint32),
        ("hand_type", C.c_int32),  # eLeapHandType：0 左手，1 右手
        ("confidence", C.c_float),
        ("visible_time", C.c_uint64),
        ("pinch_distance", C.c_float),
        ("grab_angle", C.c_float),
        ("pinch_strength", C.c_float),
        ("grab_strength", C.c_float),
        ("palm", LEAP_PALM),
        ("digits", LEAP_DIGIT * 5),
        ("arm", LEAP_BONE),
    ]


class LEAP_FRAME_HEADER(C.Structure):
    _pack_ = 1
    _fields_ = [
        ("reserved", C.c_void_p),
        ("frame_id", C.c_int64),
        ("timestamp", C.c_int64),
    ]


class LEAP_TRACKING_EVENT(C.Structure):
    _pack_ = 1
    _fields_ = [
        ("info", LEAP_FRAME_HEADER),
        ("tracking_frame_id", C.c_int64),
        ("nHands", C.c_uint32),
        ("pHands", C.POINTER(LEAP_HAND)),
        ("framerate", C.c_float),
    ]


class LEAP_CONNECTION_CONFIG(C.Structure):
    _pack_ = 1
    _fields_ = [
        ("size", C.c_uint32),
        ("flags", C.c_uint32),
        ("server_namespace", C.c_char_p),
        ("tracking_origin", C.c_int32),
    ]


class LEAP_CONNECTION_MESSAGE(C.Structure):
    _pack_ = 1
    _fields_ = [
        ("size", C.c_uint32),
        ("type", C.c_int32),
        ("pointer", C.c_void_p),
        ("device_id", C.c_uint32),
    ]


def _load_library():
    if sys.platform != "win32":
        raise RuntimeError("这个桥接目前只实现了 Windows 版 LeapC 绑定")

    for path in DLL_PATHS:
        if not os.path.exists(path):
            continue
        # LeapC.dll 依赖同目录下的其他运行库，先把目录加入搜索路径
        try:
            _dll_directories.append(os.add_dll_directory(os.path.dirname(path)))
        except OSError:
            pass
        return C.WinDLL(path)

    raise RuntimeError(
        "找不到 LeapC.dll。请确认 Ultraleap Hyperion 已安装，并且安装时勾选了 SDK。"
        "已尝试路径：\n" + "\n".join(DLL_PATHS)
    )


_dll = None
_dll_directories = []


def library():
    global _dll
    if _dll is None:
        dll = _load_library()
        dll.LeapCreateConnection.argtypes = [
            C.POINTER(LEAP_CONNECTION_CONFIG),
            C.POINTER(C.c_void_p),
        ]
        dll.LeapCreateConnection.restype = C.c_int32
        dll.LeapOpenConnection.argtypes = [C.c_void_p]
        dll.LeapOpenConnection.restype = C.c_int32
        dll.LeapPollConnection.argtypes = [
            C.c_void_p,
            C.c_uint32,
            C.POINTER(LEAP_CONNECTION_MESSAGE),
        ]
        dll.LeapPollConnection.restype = C.c_int32
        dll.LeapCloseConnection.argtypes = [C.c_void_p]
        dll.LeapCloseConnection.restype = C.c_int32
        dll.LeapDestroyConnection.argtypes = [C.c_void_p]
        dll.LeapDestroyConnection.restype = None
        dll.LeapSetTrackingMode.argtypes = [C.c_void_p, C.c_int32]
        dll.LeapSetTrackingMode.restype = C.c_int32
        dll.LeapSetPolicyFlags.argtypes = [C.c_void_p, C.c_uint64, C.c_uint64]
        dll.LeapSetPolicyFlags.restype = C.c_int32
        dll.LeapGetNow.argtypes = []
        dll.LeapGetNow.restype = C.c_int64
        _dll = dll
    return _dll


class LeapReader:
    """阻塞式轮询追踪服务，每次 poll 返回 (事件类型, 追踪事件或 None)。"""

    def __init__(self):
        self.dll = library()
        self.connection = C.c_void_p()
        config = LEAP_CONNECTION_CONFIG()
        config.size = C.sizeof(LEAP_CONNECTION_CONFIG)
        config.flags = 0
        config.server_namespace = None
        config.tracking_origin = 0
        result = self.dll.LeapCreateConnection(C.byref(config), C.byref(self.connection))
        if result & 0xFFFFFFFF != RS_SUCCESS:
            raise RuntimeError("LeapCreateConnection 失败：0x%08X" % (result & 0xFFFFFFFF))

    def open(self):
        result = self.dll.LeapOpenConnection(self.connection)
        if result & 0xFFFFFFFF != RS_SUCCESS:
            raise RuntimeError("无法连接追踪服务：0x%08X" % (result & 0xFFFFFFFF))

    def configure_desktop(self):
        self.dll.LeapSetTrackingMode(self.connection, 0)
        self.dll.LeapSetPolicyFlags(self.connection, 1, 0)

    def poll(self, timeout_ms=100):
        message = LEAP_CONNECTION_MESSAGE()
        message.size = C.sizeof(LEAP_CONNECTION_MESSAGE)
        result = self.dll.LeapPollConnection(
            self.connection, timeout_ms, C.byref(message)
        ) & 0xFFFFFFFF
        if result == RS_TIMEOUT:
            return None, None
        if result != RS_SUCCESS:
            raise RuntimeError("LeapPollConnection 失败：0x%08X" % result)
        if message.type == EVENT_TRACKING and message.pointer:
            event = C.cast(message.pointer, C.POINTER(LEAP_TRACKING_EVENT)).contents
            return EVENT_TRACKING, event
        return message.type, None

    def close(self):
        if not self.connection:
            return
        try:
            self.dll.LeapCloseConnection(self.connection)
        except Exception:
            pass
        try:
            self.dll.LeapDestroyConnection(self.connection)
        except Exception:
            pass
        self.connection = C.c_void_p()


def event_hands(event):
    """把追踪事件里的手转成普通 dict 列表。"""
    hands = []
    if event.nHands > 2 or (event.nHands and not event.pHands):
        return hands
    for index in range(event.nHands):
        hand = event.pHands[index]
        hands.append(
            {
                "id": hand.id,
                "type": hand.hand_type,
                "pinch": hand.pinch_strength,
                "grab": hand.grab_strength,
                "extended": [bool(finger.is_extended) for finger in hand.digits],
                "palm": (hand.palm.position.x, hand.palm.position.y, hand.palm.position.z),
                "normal": (hand.palm.normal.x, hand.palm.normal.y, hand.palm.normal.z),
                "direction": (
                    hand.palm.direction.x,
                    hand.palm.direction.y,
                    hand.palm.direction.z,
                ),
                "fingers": [
                    [[bone.prev_joint.x, bone.prev_joint.y, bone.prev_joint.z] for bone in finger.bones]
                    + [[finger.bones[3].next_joint.x, finger.bones[3].next_joint.y, finger.bones[3].next_joint.z]]
                    for finger in hand.digits
                ],
            }
        )
    return hands


def attitude_from_palm(normal, direction):
    """把掌面法线换算成三轴角度（度）。

    约定：手掌自然平放、掌心朝下时三个角都接近 0。
      roll  绕「指向自己」的轴转手腕（像拧旋钮），用于横向转球；
      pitch 手腕前后俯仰，用于纵向转球；
      yaw   手掌水平左右摆，仅用于观察。
    """
    nx, ny, nz = normal
    length = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
    nx, ny, nz = nx / length, ny / length, nz / length

    roll = math.degrees(math.atan2(nx, -ny))
    pitch = math.degrees(math.atan2(nz, math.hypot(nx, ny)))

    dx, dy, dz = direction
    dlength = math.sqrt(dx * dx + dy * dy + dz * dz) or 1.0
    dx, dz = dx / dlength, dz / dlength
    yaw = math.degrees(math.atan2(dx, -dz))

    return yaw, pitch, roll
