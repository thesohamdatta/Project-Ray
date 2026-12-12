import { TelemetryPacket } from '../types/telemetry';

export const BLE_SERVICE_UUID = '4fafc201-1fb5-459e-8fcc-c5c9c331914b';
export const BLE_TELEMETRY_CHAR_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a8';
export const BLE_CONTROL_CHAR_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a9';

export interface BleConnectionCallbacks {
  onPacket: (packet: TelemetryPacket) => void;
  onDisconnected: (reason?: string) => void;
  onStatusChange: (status: string) => void;
}

interface BluetoothRemoteGATTCharacteristicLike {
  startNotifications: () => Promise<void>;
  stopNotifications: () => Promise<void>;
  addEventListener: (type: string, listener: (ev: Event) => void) => void;
  removeEventListener: (type: string, listener: (ev: Event) => void) => void;
  writeValueWithoutResponse?: (data: BufferSource) => Promise<void>;
  writeValue: (data: BufferSource) => Promise<void>;
  value?: DataView;
}

interface BluetoothDeviceLike {
  name?: string;
  id: string;
  gatt?: {
    connected: boolean;
    connect: () => Promise<{
      getPrimaryService: (uuid: string) => Promise<{
        getCharacteristic: (uuid: string) => Promise<BluetoothRemoteGATTCharacteristicLike>;
      }>;
    }>;
    disconnect: () => void;
  };
  addEventListener: (type: string, listener: () => void) => void;
}

export class QwrBleClient {
  private device: BluetoothDeviceLike | null = null;
  private telemetryChar: BluetoothRemoteGATTCharacteristicLike | null = null;
  private controlChar: BluetoothRemoteGATTCharacteristicLike | null = null;
  private lastHostMs = 0;
  private callbacks: BleConnectionCallbacks;
  private boundNotifyHandler: ((ev: Event) => void) | null = null;

  constructor(callbacks: BleConnectionCallbacks) {
    this.callbacks = callbacks;
  }

  static isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  }

  async connect(): Promise<{ deviceName: string }> {
    if (!QwrBleClient.isSupported()) {
      throw new Error('Web Bluetooth is not supported in this browser. Use Chrome or Edge on desktop/Android, or switch to the 50 Hz Simulator.');
    }

    const nav = navigator as unknown as {
      bluetooth: {
        requestDevice: (opts: {
          filters?: Array<{ services?: string[]; namePrefix?: string }>;
          optionalServices?: string[];
        }) => Promise<BluetoothDeviceLike>;
      };
    };

    this.callbacks.onStatusChange('Scanning for QWR-IMU BLE device...');

    const device = await nav.bluetooth.requestDevice({
      filters: [{ services: [BLE_SERVICE_UUID] }, { namePrefix: 'QWR-IMU' }],
      optionalServices: [BLE_SERVICE_UUID],
    });

    this.device = device;
    this.lastHostMs = 0;

    device.addEventListener('gattserverdisconnected', () => {
      this.cleanupListeners();
      this.callbacks.onDisconnected('BLE peripheral disconnected');
    });

    this.callbacks.onStatusChange(`Connecting to ${device.name || 'QWR-IMU'}...`);
    const server = await device.gatt?.connect();
    if (!server) {
      throw new Error('Failed to open GATT server connection.');
    }

    const service = await server.getPrimaryService(BLE_SERVICE_UUID);
    this.telemetryChar = await service.getCharacteristic(BLE_TELEMETRY_CHAR_UUID);

    try {
      this.controlChar = await service.getCharacteristic(BLE_CONTROL_CHAR_UUID);
    } catch {
      this.controlChar = null;
    }

    this.boundNotifyHandler = (event: Event) => {
      const target = event.target as unknown as BluetoothRemoteGATTCharacteristicLike;
      if (target?.value) {
        this.handleNotification(target.value);
      }
    };

    this.telemetryChar.addEventListener('characteristicvaluechanged', this.boundNotifyHandler);
    await this.telemetryChar.startNotifications();
    this.callbacks.onStatusChange(`Streaming 50 Hz from ${device.name || 'QWR-IMU'}`);

    return { deviceName: device.name || 'QWR-IMU-C3' };
  }

  private handleNotification(view: DataView): void {
    const now = performance.now();
    const deltaMs = this.lastHostMs > 0 ? now - this.lastHostMs : 20.0;
    this.lastHostMs = now;

    // Primary format: 20-byte packed little-endian frame
    // [0..3] uint32 deviceMs
    // [4..5] int16 qw * 10000
    // [6..7] int16 qx * 10000
    // [8..9] int16 qy * 10000
    // [10..11] int16 qz * 10000
    // [12..13] int16 roll * 100
    // [14..15] int16 pitch * 100
    // [16..17] int16 yaw * 100
    // [18] uint8 flags (bit0=calibrated, bit1=calibrating)
    // [19] uint8 seq
    if (view.byteLength === 20) {
      const deviceTimestampMs = view.getUint32(0, true);
      const qw = view.getInt16(4, true) / 10000;
      const qx = view.getInt16(6, true) / 10000;
      const qy = view.getInt16(8, true) / 10000;
      const qz = view.getInt16(10, true) / 10000;
      const roll = view.getInt16(12, true) / 100;
      const pitch = view.getInt16(14, true) / 100;
      const yaw = view.getInt16(16, true) / 100;
      const flags = view.getUint8(18);
      const seq = view.getUint8(19);

      const norm = Math.hypot(qw, qx, qy, qz) || 1;
      this.callbacks.onPacket({
        seq,
        deviceTimestampMs,
        hostTimestampMs: now,
        deltaMs,
        quaternion: {
          w: qw / norm,
          x: qx / norm,
          y: qy / norm,
          z: qz / norm,
        },
        euler: { roll, pitch, yaw },
        calibrated: (flags & 0x01) !== 0,
        calibrating: (flags & 0x02) !== 0,
        batteryMv: 4120,
      });
      return;
    }

    // Fallback UTF-8 CSV format: "seq,ms,roll,pitch,yaw,qw,qx,qy,qz"
    const text = new TextDecoder().decode(view.buffer).trim();
    const parts = text.split(',');
    if (parts.length >= 5) {
      const seq = Number(parts[0]) || 0;
      const deviceTimestampMs = Number(parts[1]) || Math.round(now);
      const roll = Number(parts[2]) || 0;
      const pitch = Number(parts[3]) || 0;
      const yaw = Number(parts[4]) || 0;
      const qw = parts[5] !== undefined ? Number(parts[5]) : 1;
      const qx = parts[6] !== undefined ? Number(parts[6]) : 0;
      const qy = parts[7] !== undefined ? Number(parts[7]) : 0;
      const qz = parts[8] !== undefined ? Number(parts[8]) : 0;

      this.callbacks.onPacket({
        seq,
        deviceTimestampMs,
        hostTimestampMs: now,
        deltaMs,
        quaternion: { w: qw, x: qx, y: qy, z: qz },
        euler: { roll, pitch, yaw },
        calibrated: true,
        calibrating: false,
        batteryMv: 4120,
      });
    }
  }

  async sendCalibrateCommand(): Promise<void> {
    if (!this.controlChar) return;
    const payload = new Uint8Array([0x01]);
    if (this.controlChar.writeValueWithoutResponse) {
      await this.controlChar.writeValueWithoutResponse(payload);
    } else {
      await this.controlChar.writeValue(payload);
    }
  }

  private cleanupListeners(): void {
    if (this.telemetryChar && this.boundNotifyHandler) {
      try {
        this.telemetryChar.removeEventListener('characteristicvaluechanged', this.boundNotifyHandler);
      } catch {
        // Ignore cleanup errors
      }
    }
    this.boundNotifyHandler = null;
  }

  disconnect(): void {
    this.cleanupListeners();
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.device = null;
    this.telemetryChar = null;
    this.controlChar = null;
    this.callbacks.onDisconnected('Disconnected by user');
  }
}
