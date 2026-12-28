import { useEffect, useRef, useState } from "react";
import { Box, Button, Group, Stack, Text, Title, ActionIcon } from "@mantine/core";
import { IconX, IconDeviceMobile, IconBell, IconShare, IconDots } from "@tabler/icons-react";
import { Capacitor } from "@capacitor/core";
import { activateWebPush, isWebPushSupported, isWebPushActive } from "../services/webPushService.js";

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

export default function InstallPrompt() {
  const [phase, setPhase] = useState(null); // null | "install" | "notifications" | "done"
  const deferredPromptRef = useRef(null);

  useEffect(() => {
    // No mostrar en APK nativa ni en desktop
    if (Capacitor.isNativePlatform() || !isMobileBrowser()) return;
    // No mostrar si ya está instalada como PWA
    if (isStandalone()) {
      // Está en standalone: comprobar si necesita activar notificaciones
      checkNotificationPhase();
      return;
    }

    // Ya descartó el banner de instalación
    if (localStorage.getItem(STORAGE_KEY) === "1") {
      checkNotificationPhase();
      return;
    }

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
  }, []);

  function checkNotificationPhase() {
    if (localStorage.getItem(NOTIF_STORAGE_KEY) === "1") return;
    if (!isWebPushSupported()) return;
    if (Notification.permission === "granted") return;
    // Breve retraso para que la app cargue primero
    setTimeout(() => setPhase("notifications"), 2500);
  }

  function dismissInstall() {
    localStorage.setItem(STORAGE_KEY, "1");
    setPhase(null);
    checkNotificationPhase();
  }

  async function handleAndroidInstall() {
    if (deferredPromptRef.current) {
      deferredPromptRef.current.prompt();
      const { outcome } = await deferredPromptRef.current.userChoice;
      deferredPromptRef.current = null;
      if (outcome === "accepted") {
        localStorage.setItem(STORAGE_KEY, "1");
        // Esperar a que se instale y luego ofrecer notificaciones
        setTimeout(() => {
          setPhase("notifications");
        }, 1500);
        return;
      }
    }
    dismissInstall();
  }

  async function handleEnableNotifications() {
    const result = await activateWebPush();
    if (result === "subscribed" || result === "denied") {
      localStorage.setItem(NOTIF_STORAGE_KEY, "1");
    }
    setPhase("done");
    setTimeout(() => setPhase(null), 2000);
  }

  function dismissNotifications() {
    localStorage.setItem(NOTIF_STORAGE_KEY, "1");
    setPhase(null);
  }

  if (!phase || phase === "done") {
    if (phase === "done") {
      return (
        <Box
          style={{
            position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 1000,
            background: "#2f9e44", color: "#fff",
            padding: "12px 16px", textAlign: "center",
            fontSize: 14, fontWeight: 500,
          }}
        >
          ✓ Notificaciones activadas
        </Box>
      );
    }
    return null;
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
            <Stack gap="xs">
              <Text size="sm" c="dimmed">
                En Safari, pulsa el botón Compartir y elige{" "}
                <Text span fw={600} c="dark">"Añadir a pantalla de inicio"</Text>.
              </Text>
              <Group gap={6} style={{ background: "var(--mantine-color-gray-0, #f8f9fa)", borderRadius: 8, padding: "8px 12px" }}>
                <IconShare size={16} color="#228be6" />
                <Text size="xs">Compartir</Text>
                <Text size="xs" c="dimmed">→</Text>
                <IconDots size={16} color="#228be6" />
                <Text size="xs">Añadir a inicio</Text>
              </Group>
              <Button variant="light" size="sm" fullWidth onClick={dismissInstall}>
                Ya lo tengo instalado
              </Button>
            </Stack>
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
