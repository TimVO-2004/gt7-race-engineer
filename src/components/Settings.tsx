import { Panel } from "../pitwall/UI"

import { useEffect, useState } from "react"
import { DEFAULT_SETTINGS, type AppSettings } from "../types/settings"

interface SettingsProps {
  units: string
  changeUnits: (v: string) => void
  // Meld een succesvolle opslag aan App.tsx.
  onSettingsSaved: (settings: AppSettings) => void
}

/**
 * GT7 Race Engineer — Settings
 *
 * Beheert de instellingen van de applicatie.
 * Alle instellingen worden lokaal opgeslagen via Electron.
 */
export default function Settings({ onSettingsSaved, units, changeUnits }: SettingsProps) {
  const [draftUnits, setDraftUnits] = useState(units)
  const [settings, setSettings] = useState<AppSettings>({
    ...DEFAULT_SETTINGS,
  })

  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [message, setMessage] = useState("")
  const [hasError, setHasError] = useState(false)

  /**
   * Laad eerder opgeslagen instellingen.
   *
   * Hierdoor blijven de instellingen behouden
   * wanneer Electron opnieuw wordt gestart.
   */
  useEffect(() => {
    let active = true

    async function loadSettings() {
      try {
        const saved = await window.electronAPI.getSettings()

        if (active) {
          setSettings(saved)
          setHasError(false)
        }
      } catch (error) {
        console.error("Failed to load settings:", error)

        if (active) {
          setMessage("Failed to load settings.")
          setHasError(true)
        }
      } finally {
        if (active) {
          setIsLoading(false)
        }
      }
    }

    void loadSettings()

    return () => {
      active = false
    }
  }, [])

  /**
   * Werk één instelling bij.
   *
   * Ondersteunt zowel numerieke waarden
   * als tekst, zoals het IPv4-adres.
   */
  function updateSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    setSettings((previous) => ({
      ...previous,
      [key]: value,
    }))

    setMessage("")
    setHasError(false)
  }

  /**
   * Controleer het ingevoerde IPv4-adres.
   *
   * Het placeholderadres is toegestaan.
   * Een ander adres moet uit vier geldige
   * getallen tussen 0 en 255 bestaan.
   */
  function isValidIPv4(address: string): boolean {
    if (address === "999.999.999.999") {
      return true
    }

    const parts = address.split(".")

    if (parts.length !== 4) {
      return false
    }

    return parts.every((part) => {
      if (!/^(0|[1-9]\d{0,2})$/.test(part)) {
        return false
      }

      const number = Number(part)

      return number >= 0 && number <= 255
    })
  }

  /**
   * Bewaar de instellingen via Electron.
   *
   * Na het opslaan ontvangt App.tsx
   * de nieuwe waarden.
   */
  async function handleSave() {
    setMessage("")

    // Controleer het IP-adres voordat we opslaan.
    if (!isValidIPv4(settings.ps5IpAddress.trim())) {
      setHasError(true)
      setMessage("Invalid PS5 IPv4 address. Example: 192.0.2.10")
      return
    }

    setIsSaving(true)

    try {
      const saved = await window.electronAPI.saveSettings(settings)

      setSettings(saved)

      // Geef de nieuwe instellingen door aan App.tsx.
      changeUnits(draftUnits)
      onSettingsSaved(saved)

      setHasError(false)
      setMessage("Settings saved successfully.")
    } catch (error) {
      console.error("Failed to save settings:", error)

      setHasError(true)
      setMessage("Failed to save settings. Check the values.")
    } finally {
      setIsSaving(false)
    }
  }

  /**
   * Herstel de standaardinstellingen.
   *
   * De wijzigingen worden pas definitief
   * opgeslagen na Save Settings.
   */
  function handleReset() {
    setDraftUnits("km/h")
    setSettings({ ...DEFAULT_SETTINGS })

    setMessage("Default values restored. Click Save Settings to apply.")

    setHasError(false)
  }

  return (
    <div>
      {isLoading ? (
        <p>Loading settings...</p>
      ) : (
        <>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Panel title="Fuel & pit strategy" icon="fuel">
              <div className="grid gap-4 p-4">
                {/* Extra brandstofreserve */}
                <label className="settings-field">
                  <span>Fuel Safety Margin (Laps)</span>
                  <small>Extra fuel reserve in laps (0–10)</small>

                  <input
                    type="number"
                    min="0"
                    max="10"
                    step="0.5"
                    value={settings.fuelSafetyMargin}
                    onChange={(event) => updateSetting("fuelSafetyMargin", event.target.valueAsNumber)}
                  />
                </label>

                {/* Geschat pitstraatverlies */}
                <label className="settings-field">
                  <span>Pitlane Time Loss</span>
                  <small>Estimated pitlane time loss in seconds (0–300)</small>

                  <input
                    type="number"
                    min="0"
                    max="300"
                    step="1"
                    value={settings.pitlaneTimeLoss}
                    onChange={(event) => updateSetting("pitlaneTimeLoss", event.target.valueAsNumber)}
                  />
                </label>

                {/* Tanken per seconde */}
                <label className="settings-field">
                  <span>Refuel Rate</span>
                  <small>Fuel added per second in L/s (0.1–20)</small>

                  <input
                    type="number"
                    min="0.1"
                    max="20"
                    step="0.1"
                    value={settings.refuelRate}
                    onChange={(event) => updateSetting("refuelRate", event.target.valueAsNumber)}
                  />
                </label>

                {/* Brandstofwaarschuwing */}
                <label className="settings-field">
                  <span>Fuel Warning Threshold</span>
                  <small>Fuel percentage for warnings (0–100%)</small>

                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    value={settings.fuelWarningThreshold}
                    onChange={(event) => updateSetting("fuelWarningThreshold", event.target.valueAsNumber)}
                  />
                </label>
              </div>
            </Panel>
            <div className="grid gap-4">
              <Panel title="Display" icon="monitor">
                <div className="p-4">
                  <label className="settings-field">
                    Speed units
                    <select
                      className="field"
                      value={draftUnits}
                      onChange={(e) => setDraftUnits(e.target.value)}
                    >
                      <option value="km/h">Kilometres per hour (km/h)</option>
                      <option value="mph">Miles per hour (mph)</option>
                    </select>
                  </label>
                </div>
              </Panel>
              <Panel title="Simulation & connections" icon="radio">
                <div className="grid gap-4 p-4">
                  <label className="settings-field">
                    <span>Telemetry Update Interval</span>
                    <small>Refresh interval in milliseconds (50–1000)</small>

                    <input
                      type="number"
                      min="50"
                      max="1000"
                      step="10"
                      value={settings.telemetryUpdateInterval}
                      onChange={(event) =>
                        updateSetting("telemetryUpdateInterval", event.target.valueAsNumber)
                      }
                    />
                  </label>

                  {/* Lokaal IPv4-adres van de PS5 */}
                  <label className="settings-field">
                    <span>PS5 IP Address</span>
                    <small>Local IPv4 address of your PlayStation 5</small>

                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="192.0.2.10"
                      value={settings.ps5IpAddress}
                      onChange={(event) => updateSetting("ps5IpAddress", event.target.value)}
                    />
                  </label>
                </div>

                {/* Instellingen opslaan of herstellen */}
              </Panel>
            </div>
          </div>
          <div className="settings-actions my-4">
            <button className="primary" disabled={isSaving} onClick={() => void handleSave()}>
              {isSaving ? "Saving..." : "Save Settings"}
            </button>

            <button className="btn" disabled={isSaving} onClick={handleReset}>
              Restore Defaults
            </button>
          </div>

          {/* Feedback na opslaan */}
          {message && (
            <p className={hasError ? "text-critical" : "text-ok"} role="status">
              {message}
            </p>
          )}
        </>
      )}
    </div>
  )
}
