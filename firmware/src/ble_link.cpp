#include "ble_link.h"

#include <NimBLEDevice.h>

#include "config.h"
#include "orientation_packet.h"

namespace project_ray {

namespace {

NimBLEServer* g_server = nullptr;
NimBLECharacteristic* g_orientation_char = nullptr;
volatile bool g_client_connected = false;

class ServerCallbacks : public NimBLEServerCallbacks {
  void onConnect(NimBLEServer* server, NimBLEConnInfo& conn_info) override {
    g_client_connected = true;
    // Request 15-20 ms connection interval for reliable 50 Hz notifications.
    server->updateConnParams(conn_info.getConnHandle(),
                             config::kBleConnIntervalMinUnits,
                             config::kBleConnIntervalMaxUnits,
                             0,
                             100);
  }

  void onDisconnect(NimBLEServer* /*server*/,
                    NimBLEConnInfo& /*conn_info*/,
                    int /*reason*/) override {
    g_client_connected = false;
    NimBLEDevice::startAdvertising();
  }
};

ServerCallbacks g_server_callbacks;

}  // namespace

void BleLink::begin() {
  NimBLEDevice::init(config::kBleDeviceName);
  NimBLEDevice::setPower(ESP_PWR_LVL_N0);  // 0 dBm (~170 mA peak, ample for desktop)

  g_server = NimBLEDevice::createServer();
  g_server->setCallbacks(&g_server_callbacks);

  NimBLEService* service = g_server->createService(config::kBleServiceUuid);
  g_orientation_char = service->createCharacteristic(
      config::kBleOrientationCharUuid,
      NIMBLE_PROPERTY::NOTIFY);

  service->start();

  NimBLEAdvertising* advertising = NimBLEDevice::getAdvertising();
  advertising->addServiceUUID(config::kBleServiceUuid);
  advertising->setName(config::kBleDeviceName);
  advertising->enableScanResponse(true);
  advertising->start();
}

bool BleLink::isConnected() const { return g_client_connected; }

bool BleLink::notifyOrientation(const uint8_t* packet, std::size_t length) {
  if (!g_client_connected || g_orientation_char == nullptr ||
      packet == nullptr || length != kOrientationPacketSize) {
    return false;
  }
  g_orientation_char->setValue(packet, length);
  return g_orientation_char->notify();
}

}  // namespace project_ray
