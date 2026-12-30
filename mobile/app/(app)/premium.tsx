import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, BackHandler, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useIAP, type Purchase } from "expo-iap";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { useSession } from "../../src/auth/session";
import { AppIconPicker } from "../../src/components/AppIconPicker";
import { obfuscatedPlayAccountId } from "../../src/lib/play-account-id";
import { supabase } from "../../src/lib/supabase";
import { env } from "../../src/lib/env";
import { Backdrop } from "../../src/look/Backdrop";
import { useTheme } from "../../src/theme/ThemeProvider";
import { applyPremiumResult, formatLocalDay, giftCopy, loadPremiumState, type PremiumState } from "../../src/lib/plus-status";
import { leavePremium } from "../../src/lib/premium-back";
import { offerForPlan, planComparison, PLUS_PRODUCT_ID, priceCopy, type PlusPlan } from "../../src/lib/plus-offer";

const BENEFITS: { title: string; detail: string }[] = [
  { title: "Hasta 3 años de estadísticas", detail: "En el plan gratis ves 1 año; con Plus, tu progreso completo." },
  { title: "3 protectores de racha al mes", detail: "El plan gratis incluye 1: un día fallado no rompe tu racha." },
  { title: "Todos los colores de Kizuna", detail: "13 colores extra para personalizar tu espacio." },
  { title: "8 íconos para la app", detail: "Elige cómo se ve Kizuna en tu pantalla de inicio." },
  { title: "Exporta tus registros en CSV", detail: "Lleva tus check-ins contigo, en un archivo tuyo." },
];

type Plan = PlusPlan;
const PLAN_TITLE: Record<Plan, string> = { monthly: "Mensual", annual: "Anual" };

export default function PremiumScreen() {
  const { colors, radius, space } = useTheme();
  const router = useRouter();
  const session = useSession().session;
  const [plan, setPlan] = useState<Plan>("monthly");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [premium, setPremium] = useState<PremiumState | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);
  const premiumRef = useRef<PremiumState | null>(null);
  const seen = useRef(new Set<string>());
  const verifyRef = useRef<(purchase: Purchase) => Promise<void>>(async () => undefined);

  const iap = useIAP({
    onPurchaseSuccess: (purchase) => void verifyRef.current(purchase),
    onPurchaseError: (error) => {
      setBusy(false);
      if (error.code !== "user-cancelled") setMessage("No pudimos completar la compra. Inténtalo de nuevo.");
    },
  });
  const { connected, subscriptions, fetchProducts, requestPurchase, finishTransaction, getAvailablePurchases, availablePurchases } = iap;
  const subscription = useMemo(() => subscriptions.find((item) => item.id === PLUS_PRODUCT_ID), [subscriptions]);
  const offer = offerForPlan(subscription, plan);
  const monthlyOffer = offerForPlan(subscription, "monthly");
  const annualOffer = offerForPlan(subscription, "annual");
  const comparison = planComparison(monthlyOffer, annualOffer);
  // same rule as the web: Play entitlement OR an active owner gift (timed or forever)
  const plusActive = premium?.plus ?? false;
  const gift = premium?.gift ?? null;
  const canPurchase = premium?.canPurchase ?? false;
  const refreshPremium = useCallback(async () => {
    let result: Awaited<ReturnType<typeof loadPremiumState>> | null = null;
    try {
      result = await loadPremiumState(supabase());
    } catch {
      result = null;
    }
    // fail safe: on a failed read keep the last known state; with none, never offer a purchase
    const next = applyPremiumResult(premiumRef.current, result);
    if (!next.failed) premiumRef.current = next.state;
    setPremium(next.state);
    setStatusFailed(next.failed);
  }, []);
  const playUntil = premium?.source === "play" && premium.playExpiresAt ? formatLocalDay(premium.playExpiresAt) : null;

  const syncPurchase = useCallback(async (purchase: Purchase) => {
    const token = purchase.purchaseToken;
    if (!session?.user.id || !session.access_token || purchase.productId !== PLUS_PRODUCT_ID || !token || seen.current.has(token)) return;
    seen.current.add(token);
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`${env().apiUrl}/api/play/subscription/verify`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ productId: PLUS_PRODUCT_ID, purchaseToken: token }),
      });
      if (!response.ok) throw new Error("purchase_verification_failed");
      await finishTransaction({ purchase, isConsumable: false });
      await refreshPremium();
      setMessage("Kizuna Plus está activado en tu cuenta.");
    } catch {
      seen.current.delete(token);
      setMessage("La compra quedó pendiente de verificación. Pulsa Restaurar compra para volver a intentarlo.");
    } finally {
      setBusy(false);
    }
  }, [finishTransaction, refreshPremium, session]);
  verifyRef.current = syncPurchase;

  useEffect(() => {
    if (!connected) return;
    void fetchProducts({ skus: [PLUS_PRODUCT_ID], type: "subs" }).catch(() => setMessage("No pudimos cargar los planes desde Google Play."));
    void getAvailablePurchases().catch(() => undefined);
  }, [connected, fetchProducts, getAvailablePurchases]);

  useEffect(() => {
    for (const purchase of availablePurchases) void verifyRef.current(purchase);
  }, [availablePurchases]);

  useEffect(() => {
    void refreshPremium();
  }, [refreshPremium]);

  // the web opened this screen with replace: "‹ Perfil" and Android back reopen the web instead of doing nothing / exiting
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      leavePremium(router);
      return true;
    });
    return () => sub.remove();
  }, [router]);

  const buy = async () => {
    if (!canPurchase || !offer?.offerTokenAndroid || !session?.user.id || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      await requestPurchase({
        request: {
          google: {
            skus: [PLUS_PRODUCT_ID],
            subscriptionOffers: [{ sku: PLUS_PRODUCT_ID, offerToken: offer.offerTokenAndroid }],
            obfuscatedAccountId: await obfuscatedPlayAccountId(session.user.id),
          },
        },
        type: "subs",
      });
    } catch {
      setBusy(false);
      setMessage("Google Play no pudo iniciar la compra. Revisa tu conexión y vuelve a intentarlo.");
    }
  };

  const restore = async () => {
    if (!connected || busy) return;
    setBusy(true);
    setMessage("Buscando compras asociadas a Google Play…");
    try {
      await getAvailablePurchases();
      setMessage("Revisamos las compras disponibles. Si tienes Plus, aparecerá activo en tu cuenta.");
    } catch {
      setMessage("No pudimos consultar Google Play. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  const exportRecords = async () => {
    if (!session?.access_token || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`${env().apiUrl}/api/plus/export`, { headers: { Authorization: `Bearer ${session.access_token}` } });
      if (!response.ok) throw new Error("export_unavailable");
      const directory = FileSystem.cacheDirectory;
      if (!directory) throw new Error("file_cache_unavailable");
      const uri = `${directory}kizuna-registros.csv`;
      await FileSystem.writeAsStringAsync(uri, await response.text(), { encoding: FileSystem.EncodingType.UTF8 });
      if (!(await Sharing.isAvailableAsync())) throw new Error("sharing_unavailable");
      await Sharing.shareAsync(uri, { mimeType: "text/csv", dialogTitle: "Exportar registros de Kizuna" });
    } catch {
      setMessage("No pudimos exportar tus registros. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Backdrop under="statusBar" />
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ width: "100%", maxWidth: 480, alignSelf: "center", padding: space.lg, gap: space.md }}>
      <Pressable accessibilityRole="button" onPress={() => leavePremium(router)} style={styles.back}>
        <Text style={{ color: colors.accent, fontSize: 16 }}>‹  Perfil</Text>
      </Pressable>
      <View style={{ gap: 8 }}>
        <Text style={{ color: colors.text, fontSize: 32, fontWeight: "700" }}>Kizuna Plus</Text>
        <Text style={{ color: colors.muted, fontSize: 16, lineHeight: 23 }}>Conoce mejor tu progreso, personaliza tu espacio y lleva tus datos contigo.</Text>
      </View>
      <View style={[styles.benefits, { borderColor: colors.line, borderRadius: radius.lg, backgroundColor: colors.surface }]}>
        {BENEFITS.map((benefit) => (
          <View key={benefit.title} style={styles.benefitRow} accessibilityLabel={`${benefit.title}. ${benefit.detail}`}>
            <View style={[styles.check, { backgroundColor: colors.accentSoft }]} accessibilityElementsHidden>
              <Text style={{ color: colors.accent, fontSize: 13, fontWeight: "700" }}>✓</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.benefit, { color: colors.text, fontWeight: "600" }]}>{benefit.title}</Text>
              <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18 }}>{benefit.detail}</Text>
            </View>
          </View>
        ))}
      </View>
      {gift ? (
        <View accessibilityRole="summary" style={[styles.exportBox, { borderColor: colors.accent, borderRadius: radius.md, backgroundColor: colors.accentSoft }]}>
          <Text style={{ color: colors.text, fontSize: 17, fontWeight: "700" }}>{giftCopy(gift).title}</Text>
          <Text style={{ color: colors.muted, fontSize: 14 }}>{giftCopy(gift).detail}</Text>
          {premium?.playActive ? (
            <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>Tu suscripción de Google Play sigue activa. Puedes gestionarla o cancelarla abajo.</Text>
          ) : null}
        </View>
      ) : (
        <>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["monthly", "annual"] as const).map((item) => {
              const selected = plan === item;
              const itemOffer = item === "monthly" ? monthlyOffer : annualOffer;
              const isAnnualDeal = item === "annual" && comparison !== null;
              return (
                <Pressable
                  key={item}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${PLAN_TITLE[item]}${isAnnualDeal ? `. Mejor valor: ahorras ${comparison.savingsPct}% frente al plan mensual` : ""}`}
                  onPress={() => setPlan(item)}
                  style={[styles.plan, { borderColor: selected ? colors.accent : colors.line, backgroundColor: selected ? colors.accentSoft : colors.surface, borderRadius: radius.md }]}
                >
                  <Text style={{ color: colors.text, fontWeight: selected ? "700" : "500" }}>{PLAN_TITLE[item]}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>{item === "monthly" ? "Cada mes" : "Cada año"}</Text>
                  {itemOffer?.displayPrice ? (
                    <Text style={{ color: colors.text, fontSize: 15, fontWeight: "700" }}>{itemOffer.displayPrice}</Text>
                  ) : null}
                  {item === "monthly" ? (
                    <Text style={{ color: colors.muted, fontSize: 12 }}>Paga mes a mes, sin compromiso</Text>
                  ) : isAnnualDeal ? (
                    <>
                      <View style={[styles.badge, { backgroundColor: colors.accent, borderRadius: radius.md }]}>
                        <Text style={{ color: colors.onAccent, fontSize: 11, fontWeight: "700" }}>Mejor valor · ahorras {comparison.savingsPct}%</Text>
                      </View>
                      {comparison.annualPerMonth ? (
                        <Text style={{ color: colors.muted, fontSize: 12 }}>≈ {comparison.annualPerMonth} al mes</Text>
                      ) : null}
                    </>
                  ) : (
                    <Text style={{ color: colors.muted, fontSize: 12 }}>Un solo pago al año</Text>
                  )}
                </Pressable>
              );
            })}
          </View>
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>{priceCopy(offer, plan)}</Text>
        </>
      )}
      {playUntil ? <Text style={{ color: colors.text, fontWeight: "600" }}>Plus activo hasta el {playUntil}.</Text> : null}
      {statusFailed ? (
        <View accessibilityRole="alert" style={{ gap: 6, alignItems: "center" }}>
          <Text style={{ color: colors.muted, textAlign: "center", lineHeight: 19 }}>No pudimos revisar tu Plus. Reintenta.</Text>
          <Pressable accessibilityRole="button" onPress={() => void refreshPremium()} style={[styles.secondary, { borderRadius: radius.md, borderColor: colors.line }]}>
            <Text style={{ color: colors.accent, fontWeight: "600" }}>Reintentar</Text>
          </Pressable>
        </View>
      ) : null}
      {plusActive ? <AppIconPicker /> : null}
      {plusActive ? (
        <View style={[styles.exportBox, { borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface }]}>
          <Text style={{ color: colors.text, fontWeight: "600" }}>Tus registros</Text>
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19 }}>Descarga tus check-ins en un archivo CSV.</Text>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void exportRecords()} style={[styles.secondary, { borderRadius: radius.md, borderColor: colors.line }]}>
            {busy ? <ActivityIndicator color={colors.accent} /> : <Text style={{ color: colors.accent, fontWeight: "600" }}>Exportar CSV</Text>}
          </Pressable>
        </View>
      ) : null}
      {gift || !premium || (statusFailed && !premium.plus && !premium.canPurchase) ? null : (
        <Pressable accessibilityRole="button" disabled={!connected || !offer?.offerTokenAndroid || busy || !canPurchase} onPress={() => void buy()} style={[styles.primary, { backgroundColor: colors.accent, borderRadius: radius.md, opacity: !connected || !offer?.offerTokenAndroid || busy || !canPurchase ? 0.55 : 1 }]}>
          {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={{ color: colors.onAccent, fontSize: 16, fontWeight: "700" }}>{plusActive ? "Kizuna Plus activo" : offer ? "Continuar con Google Play" : "Planes no disponibles"}</Text>}
        </Pressable>
      )}
      {message ? <Text accessibilityRole="alert" style={{ color: colors.muted, textAlign: "center", lineHeight: 19 }}>{message}</Text> : null}
      <Pressable accessibilityRole="button" onPress={() => void restore()} disabled={!connected || busy} style={styles.linkButton}>
        <Text style={{ color: colors.accent, textDecorationLine: "underline" }}>Restaurar compra</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => void Linking.openURL("https://play.google.com/store/account/subscriptions")} style={styles.linkButton}>
        <Text style={{ color: colors.muted, textDecorationLine: "underline" }}>Gestionar o cancelar suscripción</Text>
      </Pressable>
      {gift ? null : (
        <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17, textAlign: "center" }}>La prueba gratis de un mes se ofrece a cuentas elegibles. Al terminar, comienza la renovación al precio y período que muestra Google Play antes de confirmar. Cancela antes de que termine la prueba para evitar el primer cobro.</Text>
      )}
    </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { minHeight: 44, justifyContent: "center" },
  benefits: { borderWidth: 1, padding: 16, gap: 14 },
  benefit: { fontSize: 15 },
  benefitRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  check: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", marginTop: 1 },
  badge: { alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 3, marginTop: 2 },
  exportBox: { borderWidth: 1, padding: 16, gap: 10 },
  secondary: { minHeight: 44, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  plan: { flex: 1, minHeight: 60, padding: 12, borderWidth: 1, gap: 4 },
  primary: { minHeight: 48, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  linkButton: { minHeight: 44, alignItems: "center", justifyContent: "center" },
});
