import { useEffect, useRef, useState } from "react";
import { Box, Button, Group, Stack, Text, Title, ActionIcon } from "@mantine/core";
import { IconX, IconDeviceMobile, IconBell, IconShare } from "@tabler/icons-react";
import { Capacitor } from "@capacitor/core";
import { activateWebPush, isWebPushSupported, isWebPushActive } from "../services/webPushService.js";
import { request } from "../api/api.js";

const STORAGE_KEY = "install-prompt-dismissed";
const NOTIF_STORAGE_KEY = "notif-prompt-dismissed";

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

function isMobileBrowser() {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

function isIOS() {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

function isAndroid() {
  return /Android/i.test(navigator.userAgent);
}

export default function InstallPrompt({ hasSession }) {
  const [phase, setPhase] = useState(null); // null | "install" | "notifications" | "done" | "failed" | "denied"
  const [installHandled, setInstallHandled] = useState(
    () => isStandalone() || localStorage.getItem(STORAGE_KEY) === "1"
  );
  const deferredPromptRef = useRef(null);
  const enabled = !Capacitor.isNativePlatform() && isMobileBrowser();

  useEffect(() => {
    if (!enabled || installHandled) return;

    // Capturar el evento de instalación de Android/Chrome antes de que desaparezca
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      deferredPromptRef.current = e;
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    // Mostrar el banner con un pequeño retraso para no interrumpir la carga
    const timer = setTimeout(() => setPhase("install"), 2500);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, [enabled, installHandled]);

  // Las notificaciones solo se ofrecen con sesión: la suscripción se guarda por usuario
  useEffect(() => {
    if (!enabled || !installHandled || !hasSession) return;
    if (localStorage.getItem(NOTIF_STORAGE_KEY) === "1") return;
    if (!isWebPushSupported() || Notification.permission === "denied") return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (await isWebPushActive()) return;
      try {
        // Si el servidor no tiene web push configurado, no ofrecerlo
        await request("/web-push/vapid-public-key", "GET", null, false);
      } catch {
        return;
      }
      if (!cancelled) setPhase("notifications");
    }, 2500);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      setPhase((current) => (current === "notifications" ? null : current));
    };
  }, [enabled, installHandled, hasSession]);

  function dismissInstall() {
    localStorage.setItem(STORAGE_KEY, "1");
    setPhase(null);
    setInstallHandled(true);
  }

  async function handleAndroidInstall() {
    if (deferredPromptRef.current) {
      deferredPromptRef.current.prompt();
      const { outcome } = await deferredPromptRef.current.userChoice;
      deferredPromptRef.current = null;
      if (outcome === "accepted") {
        dismissInstall();
        return;
      }
    }
    dismissInstall();
  }

  async function handleEnableNotifications() {
    let result = "error";
    try {
      result = await activateWebPush();
    } catch {
      // Se muestra como fallo
    }
    if (result === "subscribed" || result === "denied") {
      localStorage.setItem(NOTIF_STORAGE_KEY, "1");
    }
    setPhase(result === "subscribed" ? "done" : result === "denied" ? "denied" : "failed");
    setTimeout(() => setPhase(null), result === "subscribed" ? 2000 : 5000);
  }

  function dismissNotifications() {
    localStorage.setItem(NOTIF_STORAGE_KEY, "1");
    setPhase(null);
  }

  if (!phase) return null;

  if (phase === "done" || phase === "failed" || phase === "denied") {
    const messages = {
      done: "✓ Notificaciones activadas",
      failed: "No se pudieron activar las notificaciones. Inténtalo más tarde.",
      denied: "Has bloqueado las notificaciones. Actívalas en los ajustes del navegador.",
    };
    return (
      <Box
        style={{
          position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 1000,
          background: phase === "done" ? "#2f9e44" : "#c92a2a", color: "#fff",
          padding: "12px 16px", textAlign: "center",
          fontSize: 14, fontWeight: 500,
        }}
      >
        {messages[phase]}
      </Box>
    );
  }

  return (
    <Box
      style={{
        position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 1000,
        background: "var(--mantine-color-body, #fff)",
        borderTop: "1px solid var(--mantine-color-default-border, #dee2e6)",
        boxShadow: "0 -4px 20px rgba(0,0,0,0.12)",
        borderRadius: "16px 16px 0 0",
        padding: "20px 16px 28px",
      }}
    >
      {phase === "install" && (
        <Stack gap="md">
          <Group justify="space-between" align="flex-start">
            <Group gap="sm">
              <Box
                style={{
                  width: 40, height: 40, borderRadius: 10,
                  background: "#228be6",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}
              >
                <IconDeviceMobile size={22} color="#fff" />
              </Box>
              <Box>
                <Title order={5} style={{ lineHeight: 1.2 }}>Añadir a pantalla de inicio</Title>
                <Text size="xs" c="dimmed">Acceso directo y notificaciones</Text>
              </Box>
            </Group>
            <ActionIcon variant="subtle" color="gray" size="sm" onClick={dismissInstall}>
              <IconX size={16} />
            </ActionIcon>
          </Group>

          {isIOS() ? (
            <Group grow>
              <Button variant="light" color="gray" size="sm" onClick={dismissInstall}>
                Ahora no
              </Button>
              <Button
                size="sm"
                leftSection={<IconShare size={16} />}
                onClick={async () => {
                  try {
                    await navigator.share({
                      title: "Disponibilidades",
                      url: window.location.origin,
                    });
                    dismissInstall();
                  } catch {
                    // El usuario canceló el share sheet
                  }
                }}
              >
                Añadir a inicio
              </Button>
            </Group>
          ) : isAndroid() ? (
            <Stack gap="xs">
              <Text size="sm" c="dimmed">
                Instala la app para un acceso más rápido y recibir notificaciones.
              </Text>
              <Group grow>
                <Button variant="light" color="gray" size="sm" onClick={dismissInstall}>
                  Ahora no
                </Button>
                <Button size="sm" onClick={handleAndroidInstall}>
                  Instalar
                </Button>
              </Group>
            </Stack>
          ) : null}
        </Stack>
      )}

      {phase === "notifications" && (
        <Stack gap="md">
          <Group justify="space-between" align="flex-start">
            <Group gap="sm">
              <Box
                style={{
                  width: 40, height: 40, borderRadius: 10,
                  background: "#f76707",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}
              >
                <IconBell size={22} color="#fff" />
              </Box>
              <Box>
                <Title order={5} style={{ lineHeight: 1.2 }}>Activar notificaciones</Title>
                <Text size="xs" c="dimmed">Recibe avisos de eventos y disponibilidades</Text>
              </Box>
            </Group>
            <ActionIcon variant="subtle" color="gray" size="sm" onClick={dismissNotifications}>
              <IconX size={16} />
            </ActionIcon>
          </Group>
          <Text size="sm" c="dimmed">
            Activa las notificaciones para recibir avisos cuando haya nuevos eventos o cambios.
          </Text>
          <Group grow>
            <Button variant="light" color="gray" size="sm" onClick={dismissNotifications}>
              No, gracias
            </Button>
            <Button size="sm" color="orange" leftSection={<IconBell size={16} />} onClick={handleEnableNotifications}>
              Activar
            </Button>
          </Group>
        </Stack>
      )}
    </Box>
  );
}
