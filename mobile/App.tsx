import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import { LinearGradient } from "expo-linear-gradient";
import * as SecureStore from "expo-secure-store";

const DEFAULT_API_URL = "http://192.168.1.105:8000";
const SUPPORT_EMAIL = "mobileiinvoice@gmail.com";
const SUPPORT_PHONE = "0343 222 00 01";
const VOICE_GREEN = "#2D6A2E";
const REQUEST_TIMEOUT_MS = 15000;

const SECURE_KEYS = {
  AUTH_TOKEN: "fatura_asistani_auth_token_v1",
  USER_SESSION: "fatura_asistani_user_session_v1",
  LOCAL_USERS: "fatura_asistani_local_users_v1",
  API_URL: "fatura_asistani_api_url_v1",
  API_KEY: "fatura_asistani_api_key_v1",
} as const;

interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  companyName?: string;
}

interface StoredLocalUser extends AuthUser {
  passwordHash: string;
}

interface InvoiceItem {
  id?: number;
  description: string;
  quantity: number;
  unit_price: number;
  line_total?: number;
}

interface EditableItem {
  key: string;
  description: string;
  quantity: string;
  unit_price: string;
}

interface InvoiceRecord {
  id: number;
  invoice_no: string;
  issue_date: string;
  subtotal: number;
  vat_rate: number;
  vat_amount: number;
  total_amount: number;
  notes?: string | null;
  customer_name: string;
  items: InvoiceItem[];
}

interface ParsedDraft {
  customer_name: string | null;
  issue_date: string;
  vat_rate: number;
  items: InvoiceItem[];
  missing_fields: string[];
}

const CREATE_SAMPLE_PROMPTS = {
  tr: [
    "Ahmet Yılmaz'a 5000 TL yazılım danışmanlığı",
    "Kaya Bilişim'e 2 adet sunucu bakımı 3500 TL",
  ],
  en: [
    "5000 TRY software consulting for Ahmet Yilmaz",
    "2 server maintenance items for Kaya Bilisim 3500 TRY",
  ],
};

const TRANSLATIONS = {
  tr: {
    welcomeHome: "Fatura Asistanınıza\nHoş geldiniz",
    createTitle: "Yeni Fatura\nOluştur!",
    editTitlePrefix: "Faturayı Düzenle,\n",
    listTitle: "Faturalar ve\nGelir Özeti",
    settingsTitle: "Ayarlar",
    tabWeek: "Bu Hafta",
    tabMonth: "Bu Ay",
    tabHigh: "1000₺ Üzeri",
    tabFavorites: "Favori Müşteriler",
    tabTips: "Örnek Komutlar",
    quickCommandsTitle: "Hızlı Sesli / Metin Komutları",
    hide: "Gizle",
    voiceInvoiceLabel: "Sesli Fatura",
    listening: "Dinleniyor...",
    quickInvoiceQuestion: "Hızlı fatura\nkeselim mi?",
    stopAndParse: "Durdur & Çöz",
    processing: "İşleniyor...",
    createByVoice: "Sesle Oluştur",
    totalAmountLabel: "Toplam Tutar",
    invoiceWord: "Fatura",
    thisMonthPrefix: "Bu ay",
    newBtn: "+ Yeni",
    detailBtn: "Detay",
    recentInvoicesTitle: "Son Kesilen Faturalar",
    noInvoicesYet: "Henüz kesilmiş fatura yok. Sesle veya + butonundan ekleyebilirsin.",
    seeAllInvoices: "Tüm Faturaları Gör",
    manualEntryTitle: "Manuel Fatura Girişi",
    editInvoiceTitlePrefix: "Fatura Düzenleme",
    clearForm: "Formu Temizle",
    customerLabel: "Müşteri Adı / Ünvanı",
    customerPlaceholder: "Örn: Ahmet Yılmaz",
    dateLabel: "Fatura Tarihi",
    vatLabel: "KDV (%)",
    itemsTitle: "Fatura Kalemleri",
    itemHashPrefix: "Kalem #",
    deleteWord: "Sil",
    itemDescPlaceholder: "Hizmet / ürün açıklaması",
    qtyLabel: "Adet",
    unitPriceLabel: "Birim Fiyat (₺)",
    subtotalLabel: "Ara Toplam",
    vatSummaryPrefix: "KDV (%)",
    grandTotalLabel: "Genel Toplam",
    saving: "Kaydediliyor...",
    saveChanges: "Değişiklikleri Kaydet",
    createInvoiceBtn: "Faturayı Oluştur",
    searchPlaceholder: "Sesle veya yazarak fatura ara...",
    detailedSummaryTitle: "Detaylı Finansal Özet",
    recordsSuffix: "Kayıt",
    allInvoicesTotalCaption: "Tüm Kesilen Faturaların Genel Toplamı (KDV Dahil)",
    weekInvoicesTotalCaption: "Bu Haftaki Faturaların Toplamı (KDV Dahil)",
    monthInvoicesTotalCaption: "Bu Ayki Faturaların Toplamı (KDV Dahil)",
    highInvoicesTotalCaption: "1000₺ Üzeri Faturaların Toplamı (KDV Dahil)",
    favInvoicesTotalCaption: "Favori Müşteri Faturalarının Toplamı (KDV Dahil)",
    exclVatLabel: "KDV Hariç Tutar",
    totalVatLabel: "Toplam KDV",
    avgInvoiceLabel: "Ortalama Fatura",
    topCustomerLabel: "En Çok Kazandıran",
    favCustomersTitle: "Favori Müşteriler (En Çok Fatura Kesilenler)",
    weekInvoicesPrefix: "Bu Haftaki Faturalar",
    monthInvoicesPrefix: "Bu Ayki Faturalar",
    highInvoicesPrefix: "1000₺ Üzeri Faturalar",
    favCustomerInvoicesSuffix: "Faturaları",
    favCustomersInvoicesTitle: "Favori Müşteri Faturaları",
    allInvoicesPrefix: "Tüm Faturalar",
    resetFilter: "Filtreyi Sıfırla",
    noMatchingInvoices: "Seçili filtre veya aramaya uygun fatura bulunamadı.",
    languageSectionTitle: "Language",
    turkish: "Türkçe",
    english: "English",
    supportSectionTitle: "Yardım ve Destek",
    emailLabel: "E-posta",
    phoneLabel: "Telefon",
    aboutSectionTitle: "Uygulama Hakkında",
    aboutDescription: "Sesli ve akıllı fatura oluşturma, arama ve gelir takibi mobil uygulaması.",
    appNameLabel: "Uygulama Adı",
    appNameValue: "Fatura Asistanı",
    versionLabel: "Sürüm",
    serverSectionTitle: "Sunucu & Güvenlik Ayarları",
    apiUrlLabel: "Backend API Adresi",
    apiKeyPlaceholder: "Opsiyonel API anahtarı",
    saveAndRefresh: "Kaydet ve Yenile",
    logoutBtn: "Güvenli Çıkış Yap",
    navHome: "Ana Sayfa",
    navCreate: "Yeni Fatura",
    navInvoices: "Faturalar",
    navSettings: "Ayarlar",
    modalDatePrefix: "Tarih:",
    modalVatPrefix: "KDV: %",
    editBtn: "Düzenle",
    shareBtn: "Paylaş",
    deleteBtn: "Sil",
    manualNote: "Manuel kayıt",
    voiceNotePrefix: "Ses komutu:",
    shareHeaderPrefix: "FATURA ÖZETİ",
    shareCustomer: "Müşteri:",
    shareDate: "Tarih:",
    shareItems: "Kalemler:",
    shareSubtotal: "Ara Toplam:",
    shareVatPrefix: "KDV (%",
    shareTotal: "Genel Toplam:",
    loginTitle: "Hesabınıza\nGiriş Yapın",
    registerTitle: "Yeni Hesap\nOluşturun",
    authSubtitle: "Güvenli oturum ve şifreli veri erişimi",
    fullNameLabel: "Ad Soyad",
    fullNamePlaceholder: "Örn: Melike Çetinkaya",
    companyLabel: "Firma / Ünvan (Opsiyonel)",
    companyPlaceholder: "Örn: Nefport Finans",
    emailInputLabel: "E-posta Adresi",
    emailPlaceholder: "ornek@alanadi.com",
    passwordInputLabel: "Şifre",
    passwordPlaceholder: "En az 8 karakter",
    confirmPasswordLabel: "Şifre Tekrar",
    confirmPasswordPlaceholder: "Şifrenizi tekrar girin",
    showPassword: "Göster",
    hidePassword: "Gizle",
    loginSubmitBtn: "Giriş Yap",
    registerSubmitBtn: "Kayıt Ol",
    noAccountText: "Hesabınız yok mu?",
    haveAccountText: "Zaten hesabınız var mı?",
    goRegisterBtn: "Kayıt Ol",
    goLoginBtn: "Giriş Yap",
    securityNotice: "Oturum bilgileri SecureStore'da şifreli saklanır. Hatalı girişte kaba kuvvet koruması aktifleşir.",
    passwordRulesHint: "En az 8 karakter, büyük/küçük harf ve rakam önerilir.",
  },
  en: {
    welcomeHome: "Welcome to Your\nInvoice Assistant",
    createTitle: "Create New\nInvoice!",
    editTitlePrefix: "Edit Invoice,\n",
    listTitle: "Invoices &\nRevenue Summary",
    settingsTitle: "Settings",
    tabWeek: "This Week",
    tabMonth: "This Month",
    tabHigh: "Over ₺1,000",
    tabFavorites: "Favorite Customers",
    tabTips: "Sample Prompts",
    quickCommandsTitle: "Quick Voice / Text Prompts",
    hide: "Hide",
    voiceInvoiceLabel: "Voice Invoice",
    listening: "Listening...",
    quickInvoiceQuestion: "Create a quick\ninvoice?",
    stopAndParse: "Stop & Parse",
    processing: "Processing...",
    createByVoice: "Create by Voice",
    totalAmountLabel: "Total Amount",
    invoiceWord: "Invoices",
    thisMonthPrefix: "This month",
    newBtn: "+ New",
    detailBtn: "Details",
    recentInvoicesTitle: "Recent Invoices",
    noInvoicesYet: "No invoices yet. You can create one by voice or using the + button.",
    seeAllInvoices: "See All Invoices",
    manualEntryTitle: "Manual Invoice Entry",
    editInvoiceTitlePrefix: "Editing Invoice",
    clearForm: "Clear Form",
    customerLabel: "Customer Name / Title",
    customerPlaceholder: "e.g. Ahmet Yilmaz",
    dateLabel: "Issue Date",
    vatLabel: "VAT (%)",
    itemsTitle: "Invoice Items",
    itemHashPrefix: "Item #",
    deleteWord: "Delete",
    itemDescPlaceholder: "Service / product description",
    qtyLabel: "Qty",
    unitPriceLabel: "Unit Price (₺)",
    subtotalLabel: "Subtotal",
    vatSummaryPrefix: "VAT (%)",
    grandTotalLabel: "Grand Total",
    saving: "Saving...",
    saveChanges: "Save Changes",
    createInvoiceBtn: "Create Invoice",
    searchPlaceholder: "Search invoices by voice or text...",
    detailedSummaryTitle: "Detailed Financial Summary",
    recordsSuffix: "Records",
    allInvoicesTotalCaption: "Grand Total of All Issued Invoices (VAT Included)",
    weekInvoicesTotalCaption: "This Week's Invoices Total (VAT Included)",
    monthInvoicesTotalCaption: "This Month's Invoices Total (VAT Included)",
    highInvoicesTotalCaption: "Invoices Over ₺1,000 Total (VAT Included)",
    favInvoicesTotalCaption: "Favorite Customers Invoices Total (VAT Included)",
    exclVatLabel: "Net Amount (Excl. VAT)",
    totalVatLabel: "Total VAT",
    avgInvoiceLabel: "Average Invoice",
    topCustomerLabel: "Top Earner",
    favCustomersTitle: "Favorite Customers (Most Billed)",
    weekInvoicesPrefix: "This Week's Invoices",
    monthInvoicesPrefix: "This Month's Invoices",
    highInvoicesPrefix: "Invoices Over ₺1,000",
    favCustomerInvoicesSuffix: "Invoices",
    favCustomersInvoicesTitle: "Favorite Customer Invoices",
    allInvoicesPrefix: "All Invoices",
    resetFilter: "Reset Filter",
    noMatchingInvoices: "No invoices found for the selected filter or search.",
    languageSectionTitle: "Language",
    turkish: "Türkçe",
    english: "English",
    supportSectionTitle: "Help and Support",
    emailLabel: "Email",
    phoneLabel: "Phone",
    aboutSectionTitle: "About App",
    aboutDescription: "Mobile application for voice and smart invoice creation, search, and revenue tracking.",
    appNameLabel: "App Name",
    appNameValue: "Invoice Assistant",
    versionLabel: "Version",
    serverSectionTitle: "Server & Security Settings",
    apiUrlLabel: "Backend API URL",
    apiKeyPlaceholder: "Optional API key",
    saveAndRefresh: "Save & Refresh",
    logoutBtn: "Secure Sign Out",
    navHome: "Home",
    navCreate: "New Invoice",
    navInvoices: "Invoices",
    navSettings: "Settings",
    modalDatePrefix: "Date:",
    modalVatPrefix: "VAT: %",
    editBtn: "Edit",
    shareBtn: "Share",
    deleteBtn: "Delete",
    manualNote: "Manual entry",
    voiceNotePrefix: "Voice command:",
    shareHeaderPrefix: "INVOICE SUMMARY",
    shareCustomer: "Customer:",
    shareDate: "Date:",
    shareItems: "Items:",
    shareSubtotal: "Subtotal:",
    shareVatPrefix: "VAT (%",
    shareTotal: "Grand Total:",
    loginTitle: "Sign In to\nYour Account",
    registerTitle: "Create a\nNew Account",
    authSubtitle: "Protected session & encrypted local credential vault",
    fullNameLabel: "Full Name",
    fullNamePlaceholder: "e.g. Melike Cetinkaya",
    companyLabel: "Company / Title (Optional)",
    companyPlaceholder: "e.g. Nefport Finance",
    emailInputLabel: "Email Address",
    emailPlaceholder: "name@example.com",
    passwordInputLabel: "Password",
    passwordPlaceholder: "At least 8 characters",
    confirmPasswordLabel: "Confirm Password",
    confirmPasswordPlaceholder: "Re-enter your password",
    showPassword: "Show",
    hidePassword: "Hide",
    loginSubmitBtn: "Sign In",
    registerSubmitBtn: "Sign Up",
    noAccountText: "Don't have an account?",
    haveAccountText: "Already have an account?",
    goRegisterBtn: "Sign Up",
    goLoginBtn: "Sign In",
    securityNotice: "Session tokens are stored in SecureStore. Brute-force throttling activates after repeated failed attempts.",
    passwordRulesHint: "Use at least 8 characters with uppercase, lowercase, and numbers.",
  },
} as const;

function formatTopDate(date: Date, lang: "tr" | "en"): string {
  const trMonths = [
    "Ocak",
    "Şubat",
    "Mart",
    "Nisan",
    "Mayıs",
    "Haziran",
    "Temmuz",
    "Ağustos",
    "Eylül",
    "Ekim",
    "Kasım",
    "Aralık",
  ];
  const enMonths = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const months = lang === "en" ? enMonths : trMonths;
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()} ⌄`;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

function evaluatePasswordStrength(password: string): {
  valid: boolean;
  reason?: string;
} {
  if (password.length < 8) {
    return { valid: false, reason: "Şifre en az 8 karakter olmalıdır." };
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      valid: false,
      reason: "Şifre en az bir büyük harf, bir küçük harf ve bir rakam içermelidir.",
    };
  }
  return { valid: true };
}

function computeDigest(raw: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i * 31;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0)
    .toString(16)
    .padStart(8, "0")}`;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

function createEmptyItem(): EditableItem {
  return {
    key: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    description: "",
    quantity: "1",
    unit_price: "",
  };
}

function uploadAudioViaXHR(
  url: string,
  uri: string,
  apiKey?: string,
  authToken?: string
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.timeout = REQUEST_TIMEOUT_MS;

    if (apiKey?.trim()) {
      xhr.setRequestHeader("X-API-Key", apiKey.trim());
    }
    if (authToken?.trim()) {
      xhr.setRequestHeader("Authorization", `Bearer ${authToken.trim()}`);
    }

    const formData = new FormData();
    formData.append("file", {
      uri,
      name: "command.m4a",
      type: "audio/m4a",
    } as any);

    xhr.onload = () => {
      resolve({
        status: xhr.status,
        body: xhr.responseText || "",
      });
    };

    xhr.ontimeout = () => {
      reject(new Error("Ses yükleme isteği zaman aşımına uğradı."));
    };

    xhr.onerror = () => {
      reject(new Error("Ses dosyası yüklenirken ağ hatası oluştu."));
    };

    xhr.send(formData as any);
  });
}

function ReceiptBadgeIcon() {
  return (
    <View style={styles.receiptIconWrapper}>
      <View style={styles.receiptTopRollBack} />
      <LinearGradient
        colors={["#FFFFFF", "#F4F8FC", "#E2ECF7"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.receiptMainSheet}
      >
        <View style={styles.receiptHeaderBar} />
        <View style={styles.receiptRule} />
        <View style={styles.receiptLineRow}>
          <View style={[styles.receiptLineLeft, { width: 10 }]} />
          <View style={styles.receiptLineRight} />
        </View>
        <View style={styles.receiptLineRow}>
          <View style={[styles.receiptLineLeft, { width: 7 }]} />
          <View style={styles.receiptLineRight} />
        </View>
        <View style={styles.receiptLineRow}>
          <View style={[styles.receiptLineLeft, { width: 11 }]} />
          <View style={styles.receiptLineRight} />
        </View>
        <View style={styles.receiptLineRow}>
          <View style={[styles.receiptLineLeft, { width: 8 }]} />
          <View style={styles.receiptLineRight} />
        </View>
        <View style={styles.receiptLineRow}>
          <View style={[styles.receiptLineLeft, { width: 10 }]} />
          <View style={styles.receiptLineRight} />
        </View>
      </LinearGradient>
      <View style={styles.receiptBottomWaveBack} />
      <LinearGradient
        colors={["#DCE7F4", "#FFFFFF", "#F1F6FC"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.receiptBottomWaveFront}
      />
    </View>
  );
}

export default function App() {
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(DEFAULT_API_URL);
  const [apiKey, setApiKey] = useState<string>("");

  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authScreen, setAuthScreen] = useState<"login" | "register">("login");

  const [fullName, setFullName] = useState<string>("");
  const [companyName, setCompanyName] = useState<string>("");
  const [authEmail, setAuthEmail] = useState<string>("");
  const [authPassword, setAuthPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [authSubmitting, setAuthSubmitting] = useState<boolean>(false);
  const [failedLoginCount, setFailedLoginCount] = useState<number>(0);
  const [lockoutUntil, setLockoutUntil] = useState<number>(0);

  const [activeTab, setActiveTab] = useState<"home" | "create" | "list" | "settings">("home");
  const [language, setLanguage] = useState<"tr" | "en">("tr");

  const [quickFilter, setQuickFilter] = useState<
    "none" | "week" | "month" | "high" | "favorites"
  >("none");
  const [selectedFavoriteCustomer, setSelectedFavoriteCustomer] = useState<string | null>(null);
  const [showTips, setShowTips] = useState<boolean>(false);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState<boolean>(false);

  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [checkedInvoiceIds, setCheckedInvoiceIds] = useState<Record<number, boolean>>({});
  const [loadingList, setLoadingList] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searching, setSearching] = useState<boolean>(false);

  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(null);
  const [editingInvoiceId, setEditingInvoiceId] = useState<number | null>(null);
  const [editingInvoiceNo, setEditingInvoiceNo] = useState<string>("");

  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recordingMode, setRecordingMode] = useState<"none" | "create" | "search">("none");
  const [processingVoice, setProcessingVoice] = useState<boolean>(false);
  const [processingSearchVoice, setProcessingSearchVoice] = useState<boolean>(false);
  const [transcript, setTranscript] = useState<string>("");

  const [draft, setDraft] = useState<ParsedDraft | null>(null);
  const [customerName, setCustomerName] = useState<string>("");
  const [issueDate, setIssueDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [vatRate, setVatRate] = useState<string>("20");
  const [items, setItems] = useState<EditableItem[]>([createEmptyItem()]);
  const [savingInvoice, setSavingInvoice] = useState<boolean>(false);

  const pulseAnim = useRef(new Animated.Value(1)).current;

  const t = TRANSLATIONS[language];
  const locale = language === "en" ? "en-US" : "tr-TR";
  const isRecordingCreate = recordingMode === "create";
  const isRecordingSearch = recordingMode === "search";
  const topDateLabel = useMemo(() => formatTopDate(new Date(), language), [language]);

  useEffect(() => {
    const showSub = Keyboard.addListener("keyboardDidShow", () => {
      setIsKeyboardVisible(true);
    });
    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      setIsKeyboardVisible(false);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    const bootstrapSession = async () => {
      try {
        const [savedToken, savedUserRaw, savedUrl, savedKey] = await Promise.all([
          SecureStore.getItemAsync(SECURE_KEYS.AUTH_TOKEN),
          SecureStore.getItemAsync(SECURE_KEYS.USER_SESSION),
          SecureStore.getItemAsync(SECURE_KEYS.API_URL),
          SecureStore.getItemAsync(SECURE_KEYS.API_KEY),
        ]);

        if (savedUrl) setApiBaseUrl(savedUrl);
        if (savedKey) setApiKey(savedKey);

        if (savedToken && savedUserRaw) {
          const parsedUser: AuthUser = JSON.parse(savedUserRaw);
          setAuthToken(savedToken);
          setCurrentUser(parsedUser);
        }
      } catch {
      } finally {
        setAuthReady(true);
      }
    };
    bootstrapSession();
  }, []);

  useEffect(() => {
    if (recordingMode !== "none") {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.08,
            duration: 500,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 0.96,
            duration: 500,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      );
      loop.start();
      return () => loop.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [recordingMode, pulseAnim]);

  const persistSession = async (token: string, user: AuthUser) => {
    await SecureStore.setItemAsync(SECURE_KEYS.AUTH_TOKEN, token);
    await SecureStore.setItemAsync(SECURE_KEYS.USER_SESSION, JSON.stringify(user));
    setAuthToken(token);
    setCurrentUser(user);
    setAuthPassword("");
    setConfirmPassword("");
    setFailedLoginCount(0);
    setLockoutUntil(0);
  };

  const handleLogout = async () => {
    try {
      await Promise.all([
        SecureStore.deleteItemAsync(SECURE_KEYS.AUTH_TOKEN),
        SecureStore.deleteItemAsync(SECURE_KEYS.USER_SESSION),
      ]);
    } catch {}
    setAuthToken(null);
    setCurrentUser(null);
    setInvoices([]);
    setSelectedInvoice(null);
    setActiveTab("home");
    setAuthScreen("login");
    setAuthPassword("");
    setConfirmPassword("");
  };

  const registerFailedAttempt = () => {
    const nextCount = failedLoginCount + 1;
    setFailedLoginCount(nextCount);
    if (nextCount >= 4) {
      const waitSeconds = Math.min(30, (nextCount - 3) * 10);
      setLockoutUntil(Date.now() + waitSeconds * 1000);
      Alert.alert(
        "Güvenlik Koruması",
        `Çok fazla hatalı giriş denemesi yapıldı. Lütfen ${waitSeconds} saniye sonra tekrar deneyin.`
      );
      return true;
    }
    return false;
  };

  const handleLoginSubmit = async () => {
    if (Date.now() < lockoutUntil) {
      const rem = Math.ceil((lockoutUntil - Date.now()) / 1000);
      Alert.alert("Bekleme Süresi", `Lütfen ${rem} saniye bekleyin.`);
      return;
    }

    const emailTrimmed = authEmail.trim().toLowerCase();
    if (!isValidEmail(emailTrimmed)) {
      Alert.alert("Hatalı E-posta", "Lütfen geçerli bir e-posta adresi girin.");
      return;
    }
    if (!authPassword) {
      Alert.alert("Eksik Bilgi", "Lütfen şifrenizi girin.");
      return;
    }

    setAuthSubmitting(true);
    try {
      const cleanUrl = apiBaseUrl.replace(/\/+$/, "");
      try {
        const res = await fetchWithTimeout(`${cleanUrl}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: emailTrimmed,
            password: authPassword,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const token: string = data.access_token || data.token || `srv_${Date.now()}`;
          const userObj: AuthUser = data.user || {
            id: data.id || String(Date.now()),
            fullName: data.full_name || emailTrimmed.split("@")[0],
            email: emailTrimmed,
            companyName: data.company_name,
          };
          await persistSession(token, userObj);
          return;
        }
        if (res.status === 401 || res.status === 403) {
          if (!registerFailedAttempt()) {
            Alert.alert("Giriş Başarısız", "E-posta veya şifre hatalı.");
          }
          return;
        }
      } catch {}

      const localUsersRaw = await SecureStore.getItemAsync(SECURE_KEYS.LOCAL_USERS);
      const localUsers: StoredLocalUser[] = localUsersRaw ? JSON.parse(localUsersRaw) : [];
      const matched = localUsers.find((u) => u.email.toLowerCase() === emailTrimmed);
      const inputDigest = computeDigest(`${emailTrimmed}:${authPassword}`);

      if (matched && matched.passwordHash === inputDigest) {
        const token = `sec_${computeDigest(`${emailTrimmed}:${Date.now()}`)}`;
        await persistSession(token, {
          id: matched.id,
          fullName: matched.fullName,
          email: matched.email,
          companyName: matched.companyName,
        });
      } else if (!registerFailedAttempt()) {
        Alert.alert(
          "Giriş Başarısız",
          "E-posta veya şifre hatalı. Hesabınız yoksa Kayıt Ol düğmesine dokunun."
        );
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleRegisterSubmit = async () => {
    const nameTrimmed = fullName.trim();
    const emailTrimmed = authEmail.trim().toLowerCase();
    const companyTrimmed = companyName.trim();

    if (nameTrimmed.length < 2) {
      Alert.alert("Eksik Bilgi", "Lütfen adınızı ve soyadınızı girin.");
      return;
    }
    if (!isValidEmail(emailTrimmed)) {
      Alert.alert("Hatalı E-posta", "Lütfen geçerli bir e-posta adresi girin.");
      return;
    }

    const pwCheck = evaluatePasswordStrength(authPassword);
    if (!pwCheck.valid) {
      Alert.alert("Zayıf Şifre", pwCheck.reason || "Lütfen daha güçlü bir şifre belirleyin.");
      return;
    }

    if (authPassword !== confirmPassword) {
      Alert.alert("Şifre Uyuşmuyor", "Girdiğiniz şifreler birbirleriyle aynı değil.");
      return;
    }

    setAuthSubmitting(true);
    try {
      const cleanUrl = apiBaseUrl.replace(/\/+$/, "");
      try {
        const res = await fetchWithTimeout(`${cleanUrl}/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: nameTrimmed,
            email: emailTrimmed,
            password: authPassword,
            company_name: companyTrimmed || undefined,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const token: string = data.access_token || data.token || `srv_${Date.now()}`;
          const userObj: AuthUser = data.user || {
            id: data.id || String(Date.now()),
            fullName: nameTrimmed,
            email: emailTrimmed,
            companyName: companyTrimmed || undefined,
          };
          await persistSession(token, userObj);
          Alert.alert("Kayıt Başarılı", "Hesabınız oluşturuldu ve güvenli oturum açıldı.");
          return;
        }
      } catch {}

      const localUsersRaw = await SecureStore.getItemAsync(SECURE_KEYS.LOCAL_USERS);
      const localUsers: StoredLocalUser[] = localUsersRaw ? JSON.parse(localUsersRaw) : [];

      if (localUsers.some((u) => u.email.toLowerCase() === emailTrimmed)) {
        Alert.alert("Kayıt Mevcut", "Bu e-posta adresi ile zaten bir hesap kayıtlı.");
        return;
      }

      const newUser: StoredLocalUser = {
        id: `usr_${Date.now()}`,
        fullName: nameTrimmed,
        email: emailTrimmed,
        companyName: companyTrimmed || undefined,
        passwordHash: computeDigest(`${emailTrimmed}:${authPassword}`),
      };

      const updatedUsers = [...localUsers, newUser];
      await SecureStore.setItemAsync(SECURE_KEYS.LOCAL_USERS, JSON.stringify(updatedUsers));

      const token = `sec_${computeDigest(`${emailTrimmed}:${Date.now()}`)}`;
      await persistSession(token, {
        id: newUser.id,
        fullName: newUser.fullName,
        email: newUser.email,
        companyName: newUser.companyName,
      });
      Alert.alert("Kayıt Başarılı", "Hesabınız oluşturuldu ve sisteme giriş yapıldı.");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const toggleInvoiceCheck = (invoiceId: number) => {
    setCheckedInvoiceIds((prev) => ({
      ...prev,
      [invoiceId]: !prev[invoiceId],
    }));
  };

  const getHeaders = (includeJson = true): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (includeJson) headers["Content-Type"] = "application/json";
    if (apiKey.trim()) headers["X-API-Key"] = apiKey.trim();
    if (authToken?.trim()) headers["Authorization"] = `Bearer ${authToken.trim()}`;
    return headers;
  };

  const saveServerSettings = async () => {
    const trimmedUrl = apiBaseUrl.trim();
    if (trimmedUrl.startsWith("http://") && !trimmedUrl.includes("localhost") && !trimmedUrl.includes("192.168.")) {
      Alert.alert(
        "Güvensiz Bağlantı Uyarısı",
        "Uzak sunucularda şifreli iletişim için https:// kullanmanız önerilir."
      );
    }
    try {
      await SecureStore.setItemAsync(SECURE_KEYS.API_URL, trimmedUrl);
      await SecureStore.setItemAsync(SECURE_KEYS.API_KEY, apiKey.trim());
    } catch {}
    fetchInvoices();
  };

  const fetchInvoices = async (isPullRefresh = false) => {
    if (!authToken) return;
    if (isPullRefresh) {
      setRefreshing(true);
    } else {
      setLoadingList(true);
    }
    try {
      const cleanUrl = apiBaseUrl.replace(/\/+$/, "");
      const res = await fetchWithTimeout(`${cleanUrl}/invoices`, {
        headers: getHeaders(false),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: InvoiceRecord[] = await res.json();
      setInvoices(data);
    } catch (err: any) {
      Alert.alert(
        "Bağlantı Hatası",
        `Backend'e ulaşılamadı (${apiBaseUrl}).\nDetay: ${err?.message || err}`
      );
    } finally {
      setLoadingList(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (authToken) {
      fetchInvoices();
    }
  }, [authToken]);

  const recentCustomers = useMemo(() => {
    const unique = new Set<string>();
    invoices.forEach((inv) => {
      if (inv.customer_name?.trim()) {
        unique.add(inv.customer_name.trim());
      }
    });
    return Array.from(unique).slice(0, 6);
  }, [invoices]);

  const favoriteCustomersList = useMemo(() => {
    const map = new Map<string, { name: string; count: number; total: number }>();
    invoices.forEach((inv) => {
      const name = inv.customer_name?.trim();
      if (!name) return;
      const prev = map.get(name) || { name, count: 0, total: 0 };
      prev.count += 1;
      prev.total += inv.total_amount || 0;
      map.set(name, prev);
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count || b.total - a.total);
  }, [invoices]);

  const financialSummary = useMemo(() => {
    const totalRevenue = invoices.reduce((sum, inv) => sum + (inv.total_amount || 0), 0);
    const totalSubtotal = invoices.reduce((sum, inv) => sum + (inv.subtotal || 0), 0);
    const totalVat = invoices.reduce((sum, inv) => sum + (inv.vat_amount || 0), 0);
    const avgAmount = invoices.length > 0 ? totalRevenue / invoices.length : 0;
    const prefix = new Date().toISOString().slice(0, 7);
    const monthCount = invoices.filter((inv) => inv.issue_date?.startsWith(prefix)).length;
    return {
      totalRevenue,
      totalSubtotal,
      totalVat,
      avgAmount,
      monthCount,
    };
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    if (quickFilter === "week") {
      const now = new Date();
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const minDateStr = sevenDaysAgo.toISOString().slice(0, 10);
      return invoices.filter((inv) => (inv.issue_date || "") >= minDateStr);
    }
    if (quickFilter === "month") {
      const prefix = new Date().toISOString().slice(0, 7);
      return invoices.filter((inv) => inv.issue_date?.startsWith(prefix));
    }
    if (quickFilter === "high") {
      return invoices.filter((inv) => inv.total_amount >= 1000);
    }
    if (quickFilter === "favorites") {
      if (selectedFavoriteCustomer) {
        return invoices.filter((inv) => inv.customer_name?.trim() === selectedFavoriteCustomer);
      }
      const topNames = new Set(favoriteCustomersList.slice(0, 3).map((c) => c.name));
      return invoices.filter((inv) => topNames.has(inv.customer_name?.trim()));
    }
    return invoices;
  }, [invoices, quickFilter, selectedFavoriteCustomer, favoriteCustomersList]);

  const activeFilterSummary = useMemo(() => {
    const source = filteredInvoices;
    const totalRevenue = source.reduce((sum, inv) => sum + (inv.total_amount || 0), 0);
    const totalSubtotal = source.reduce((sum, inv) => sum + (inv.subtotal || 0), 0);
    const totalVat = source.reduce((sum, inv) => sum + (inv.vat_amount || 0), 0);
    const avgAmount = source.length > 0 ? totalRevenue / source.length : 0;

    const customerMap = new Map<string, { name: string; count: number; total: number }>();
    source.forEach((inv) => {
      const name = inv.customer_name?.trim();
      if (!name) return;
      const prev = customerMap.get(name) || { name, count: 0, total: 0 };
      prev.count += 1;
      prev.total += inv.total_amount || 0;
      customerMap.set(name, prev);
    });

    const topEarner =
      Array.from(customerMap.values()).sort((a, b) => b.total - a.total || b.count - a.count)[0] ||
      null;

    const caption =
      quickFilter === "week"
        ? t.weekInvoicesTotalCaption
        : quickFilter === "month"
        ? t.monthInvoicesTotalCaption
        : quickFilter === "high"
        ? t.highInvoicesTotalCaption
        : quickFilter === "favorites"
        ? t.favInvoicesTotalCaption
        : t.allInvoicesTotalCaption;

    return {
      count: source.length,
      totalRevenue,
      totalSubtotal,
      totalVat,
      avgAmount,
      topEarner,
      caption,
    };
  }, [filteredInvoices, quickFilter, t]);

  const executeSmartSearch = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed) {
      setQuickFilter("none");
      setSelectedFavoriteCustomer(null);
      fetchInvoices();
      return;
    }
    setSearching(true);
    try {
      const cleanUrl = apiBaseUrl.replace(/\/+$/, "");
      const res = await fetchWithTimeout(`${cleanUrl}/search-invoices`, {
        method: "POST",
        headers: getHeaders(true),
        body: JSON.stringify({ query: trimmed }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setInvoices(data.results || []);
      setQuickFilter("none");
      setSelectedFavoriteCustomer(null);
      setActiveTab("list");
    } catch (err: any) {
      Alert.alert("Arama Hatası", err?.message || "Arama yapılamadı.");
    } finally {
      setSearching(false);
    }
  };

  const applyDraftToForm = (parsed: ParsedDraft) => {
    setDraft(parsed);
    setCustomerName(parsed.customer_name || "");
    setIssueDate(parsed.issue_date || new Date().toISOString().slice(0, 10));
    setVatRate(String(parsed.vat_rate ?? 20));

    if (parsed.items && parsed.items.length > 0) {
      setItems(
        parsed.items.map((it, idx) => ({
          key: `draft_${Date.now()}_${idx}`,
          description: it.description || "",
          quantity: String(it.quantity ?? 1),
          unit_price: String(it.unit_price ?? 0),
        }))
      );
    } else {
      setItems([createEmptyItem()]);
    }
    setActiveTab("create");
  };

  const parseTextDirectly = async (sampleText: string) => {
    setTranscript(sampleText);
    setProcessingVoice(true);
    try {
      const cleanUrl = apiBaseUrl.replace(/\/+$/, "");
      const parseRes = await fetchWithTimeout(`${cleanUrl}/parse-invoice`, {
        method: "POST",
        headers: getHeaders(true),
        body: JSON.stringify({ text: sampleText }),
      });
      if (!parseRes.ok) throw new Error(`Parse hatası (${parseRes.status})`);
      const parsed: ParsedDraft = await parseRes.json();
      applyDraftToForm(parsed);
    } catch (err: any) {
      Alert.alert("Taslak Hatası", err?.message || "Örnek komut işlenemedi.");
    } finally {
      setProcessingVoice(false);
    }
  };

  const updateItemField = (key: string, field: keyof Omit<EditableItem, "key">, value: string) => {
    setItems((prev) =>
      prev.map((item) => (item.key === key ? { ...item, [field]: value } : item))
    );
  };

  const addNewItemRow = () => {
    setItems((prev) => [...prev, createEmptyItem()]);
  };

  const removeItemRow = (key: string) => {
    if (items.length <= 1) {
      setItems([createEmptyItem()]);
      return;
    }
    setItems((prev) => prev.filter((item) => item.key !== key));
  };

  const resetForm = () => {
    setDraft(null);
    setEditingInvoiceId(null);
    setEditingInvoiceNo("");
    setCustomerName("");
    setIssueDate(new Date().toISOString().slice(0, 10));
    setVatRate("20");
    setItems([createEmptyItem()]);
    setTranscript("");
  };

  const startEditingInvoice = (inv: InvoiceRecord) => {
    setSelectedInvoice(null);
    setDraft(null);
    setEditingInvoiceId(inv.id);
    setEditingInvoiceNo(inv.invoice_no);
    setCustomerName(inv.customer_name);
    setIssueDate(inv.issue_date);
    setVatRate(String(inv.vat_rate));
    setTranscript(inv.notes || "");
    setItems(
      inv.items && inv.items.length > 0
        ? inv.items.map((it, idx) => ({
            key: `edit_${inv.id}_${idx}`,
            description: it.description,
            quantity: String(it.quantity),
            unit_price: String(it.unit_price),
          }))
        : [createEmptyItem()]
    );
    setActiveTab("create");
  };

  const startRecording = async (mode: "create" | "search") => {
    try {
      const status = await AudioModule.requestRecordingPermissionsAsync();
      if (!status.granted) {
        Alert.alert("Mikrofon İzni Gerekli", "Sesli komut için mikrofon izni vermelisin.");
        return;
      }

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });

      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
      setRecordingMode(mode);
    } catch (err: any) {
      Alert.alert("Kayıt Hatası", err?.message || "Ses kaydı başlatılamadı.");
    }
  };

  const stopRecordingAndParse = async () => {
    setRecordingMode("none");
    setProcessingVoice(true);
    try {
      await audioRecorder.stop();
      await setAudioModeAsync({ allowsRecording: false });

      const uri = audioRecorder.uri;
      if (!uri) throw new Error("Ses dosyası yolu alınamadı.");

      const cleanUrl = apiBaseUrl.replace(/\/+$/, "");
      const uploadResult = await uploadAudioViaXHR(
        `${cleanUrl}/transcribe`,
        uri,
        apiKey,
        authToken || undefined
      );

      if (uploadResult.status < 200 || uploadResult.status >= 300) {
        throw new Error(`Transcribe hatası (${uploadResult.status}): ${uploadResult.body}`);
      }

      const trData = JSON.parse(uploadResult.body || "{}");
      const spokenText: string = trData.text || "";
      setTranscript(spokenText);

      if (!spokenText.trim()) {
        Alert.alert("Ses Anlaşılamadı", "Lütfen komutu biraz daha net ve yüksek sesle söyle.");
        return;
      }

      const parseRes = await fetchWithTimeout(`${cleanUrl}/parse-invoice`, {
        method: "POST",
        headers: getHeaders(true),
        body: JSON.stringify({ text: spokenText }),
      });
      if (!parseRes.ok) throw new Error(`Parse hatası (${parseRes.status})`);
      const parsed: ParsedDraft = await parseRes.json();
      applyDraftToForm(parsed);
    } catch (err: any) {
      Alert.alert("İşleme Hatası", err?.message || "Ses işlenemedi.");
    } finally {
      setProcessingVoice(false);
    }
  };

  const stopRecordingAndSearch = async () => {
    setRecordingMode("none");
    setProcessingSearchVoice(true);
    try {
      await audioRecorder.stop();
      await setAudioModeAsync({ allowsRecording: false });

      const uri = audioRecorder.uri;
      if (!uri) throw new Error("Ses dosyası yolu alınamadı.");

      const cleanUrl = apiBaseUrl.replace(/\/+$/, "");
      const uploadResult = await uploadAudioViaXHR(
        `${cleanUrl}/transcribe`,
        uri,
        apiKey,
        authToken || undefined
      );

      if (uploadResult.status < 200 || uploadResult.status >= 300) {
        throw new Error(`Transcribe hatası (${uploadResult.status}): ${uploadResult.body}`);
      }

      const trData = JSON.parse(uploadResult.body || "{}");
      const spokenQuery: string = trData.text || "";

      if (!spokenQuery.trim()) {
        Alert.alert("Ses Anlaşılamadı", "Arama komutunu tekrar söyleyebilirsin.");
        return;
      }

      setSearchQuery(spokenQuery);
      await executeSmartSearch(spokenQuery);
    } catch (err: any) {
      Alert.alert("Sesli Arama Hatası", err?.message || "Sesli arama tamamlanamadı.");
    } finally {
      setProcessingSearchVoice(false);
    }
  };

  const handleSaveInvoice = async () => {
    const vatNum = Number(vatRate.replace(",", "."));

    if (!customerName.trim()) {
      Alert.alert("Eksik Bilgi", "Lütfen müşteri adını veya ünvanını gir.");
      return;
    }

    const validItems: InvoiceItem[] = [];
    for (let i = 0; i < items.length; i++) {
      const row = items[i];
      const q = Number(row.quantity.replace(",", "."));
      const p = Number(row.unit_price.replace(",", "."));

      if (!row.description.trim() || isNaN(q) || q <= 0 || isNaN(p) || p < 0) {
        Alert.alert(
          "Eksik / Hatalı Kalem",
          `${i + 1}. kalemdeki açıklama, adet (>0) ve birim fiyatı kontrol et.`
        );
        return;
      }
      validItems.push({
        description: row.description.trim(),
        quantity: q,
        unit_price: p,
      });
    }

    setSavingInvoice(true);
    try {
      const cleanUrl = apiBaseUrl.replace(/\/+$/, "");
      const isEdit = editingInvoiceId !== null;
      const endpoint = isEdit ? `${cleanUrl}/invoices/${editingInvoiceId}` : `${cleanUrl}/invoices`;
      const method = isEdit ? "PUT" : "POST";

      const res = await fetchWithTimeout(endpoint, {
        method,
        headers: getHeaders(true),
        body: JSON.stringify({
          customer_name: customerName.trim(),
          issue_date: issueDate.trim(),
          vat_rate: isNaN(vatNum) ? 20 : vatNum,
          notes: transcript
            ? transcript.startsWith(t.voiceNotePrefix)
              ? transcript
              : `${t.voiceNotePrefix} ${transcript}`
            : t.manualNote,
          items: validItems,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `HTTP ${res.status}`);
      }

      Alert.alert("Başarılı", isEdit ? "Fatura güncellendi." : "Fatura veritabanına kaydedildi.");
      resetForm();
      await fetchInvoices();
      setActiveTab("home");
    } catch (err: any) {
      Alert.alert("Kayıt Hatası", err?.message || "Fatura kaydedilemedi.");
    } finally {
      setSavingInvoice(false);
    }
  };

  const handleDeleteInvoice = (inv: InvoiceRecord) => {
    Alert.alert(
      "Faturayı Sil",
      `${inv.invoice_no} numaralı (${inv.customer_name}) faturayı kalıcı olarak silmek istiyor musun?`,
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "Sil",
          style: "destructive",
          onPress: async () => {
            try {
              const cleanUrl = apiBaseUrl.replace(/\/+$/, "");
              const res = await fetchWithTimeout(`${cleanUrl}/invoices/${inv.id}`, {
                method: "DELETE",
                headers: getHeaders(false),
              });
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              setSelectedInvoice(null);
              await fetchInvoices();
            } catch (err: any) {
              Alert.alert("Silme Hatası", err?.message || "Fatura silinemedi.");
            }
          },
        },
      ]
    );
  };

  const handleShareInvoice = async (inv: InvoiceRecord) => {
    const itemLines = inv.items
      .map((it) => `• ${it.description} (${it.quantity} × ₺${it.unit_price})`)
      .join("\n");

    const message =
      `${t.shareHeaderPrefix} (${inv.invoice_no})\n` +
      `${t.shareCustomer} ${inv.customer_name}\n` +
      `${t.shareDate} ${inv.issue_date}\n\n` +
      `${t.shareItems}\n${itemLines}\n\n` +
      `${t.shareSubtotal} ₺${inv.subtotal.toFixed(2)}\n` +
      `${t.shareVatPrefix}${inv.vat_rate}): ₺${inv.vat_amount.toFixed(2)}\n` +
      `${t.shareTotal} ₺${inv.total_amount.toFixed(2)}`;

    try {
      await Share.share({ message });
    } catch {}
  };

  const handleCallSupport = async () => {
    const cleanedPhone = SUPPORT_PHONE.replace(/\s+/g, "");
    try {
      await Linking.openURL(`tel:${cleanedPhone}`);
    } catch {
      Alert.alert(t.phoneLabel, SUPPORT_PHONE);
    }
  };

  const handleEmailSupport = async () => {
    try {
      await Linking.openURL(`mailto:${SUPPORT_EMAIL}`);
    } catch {
      Alert.alert(t.emailLabel, SUPPORT_EMAIL);
    }
  };

  const totals = useMemo(() => {
    const subtotal = items.reduce((acc, row) => {
      const q = Number(row.quantity.replace(",", ".")) || 0;
      const p = Number(row.unit_price.replace(",", ".")) || 0;
      return acc + q * p;
    }, 0);
    const v = Number(vatRate.replace(",", ".")) || 0;
    const vatAmount = (subtotal * v) / 100;
    return {
      subtotal,
      vatAmount,
      grandTotal: subtotal + vatAmount,
    };
  }, [items, vatRate]);

  const activeListTitle = useMemo(() => {
    if (quickFilter === "week") return `${t.weekInvoicesPrefix} (${filteredInvoices.length})`;
    if (quickFilter === "month") return `${t.monthInvoicesPrefix} (${filteredInvoices.length})`;
    if (quickFilter === "high") return `${t.highInvoicesPrefix} (${filteredInvoices.length})`;
    if (quickFilter === "favorites") {
      if (selectedFavoriteCustomer) {
        return `${selectedFavoriteCustomer} ${t.favCustomerInvoicesSuffix} (${filteredInvoices.length})`;
      }
      return `${t.favCustomersInvoicesTitle} (${filteredInvoices.length})`;
    }
    return `${t.allInvoicesPrefix} (${filteredInvoices.length})`;
  }, [quickFilter, selectedFavoriteCustomer, filteredInvoices.length, t]);

  return (
    <LinearGradient
      colors={[
        "#061020",
        "#08152B",
        "#0C1F3E",
        "#112C57",
        "#173C73",
        "#1E4D8E",
        "#2960A8",
        "#3A76C2",
        "#518ED6",
        "#69A7EB",
      ]}
      locations={[0, 0.11, 0.23, 0.36, 0.49, 0.62, 0.74, 0.84, 0.92, 1]}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={styles.screenGradient}
    >
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="light-content" backgroundColor="#061020" />

        {!authReady ? (
          <View style={styles.authBootContainer}>
            <ActivityIndicator size="large" color="#FFFFFF" />
          </View>
        ) : !authToken ? (
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            <ScrollView
              contentContainerStyle={styles.authScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.authTopRow}>
                <View style={styles.topLeftGroup}>
                  <ReceiptBadgeIcon />
                  <Text style={styles.topDateText}>{topDateLabel}</Text>
                </View>

                <View style={styles.authLangMiniRow}>
                  <TouchableOpacity
                    onPress={() => setLanguage("tr")}
                    style={[
                      styles.authLangPill,
                      language === "tr" && styles.authLangPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.authLangPillText,
                        language === "tr" && styles.authLangPillTextActive,
                      ]}
                    >
                      TR
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setLanguage("en")}
                    style={[
                      styles.authLangPill,
                      language === "en" && styles.authLangPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.authLangPillText,
                        language === "en" && styles.authLangPillTextActive,
                      ]}
                    >
                      EN
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={{ marginTop: 14, marginBottom: 18 }}>
                <Text style={styles.heroGreeting}>
                  {authScreen === "login" ? t.loginTitle : t.registerTitle}
                </Text>
                <Text style={styles.authSubtitleText}>{t.authSubtitle}</Text>
              </View>

              <View style={[styles.sharpCard, styles.cardShadow]}>
                {authScreen === "register" && (
                  <>
                    <Text style={styles.inputLabel}>{t.fullNameLabel}</Text>
                    <TextInput
                      style={styles.sharpInput}
                      placeholder={t.fullNamePlaceholder}
                      placeholderTextColor="#94A3B8"
                      value={fullName}
                      onChangeText={setFullName}
                      autoCapitalize="words"
                    />

                    <Text style={styles.inputLabel}>{t.companyLabel}</Text>
                    <TextInput
                      style={styles.sharpInput}
                      placeholder={t.companyPlaceholder}
                      placeholderTextColor="#94A3B8"
                      value={companyName}
                      onChangeText={setCompanyName}
                    />
                  </>
                )}

                <Text style={styles.inputLabel}>{t.emailInputLabel}</Text>
                <TextInput
                  style={styles.sharpInput}
                  placeholder={t.emailPlaceholder}
                  placeholderTextColor="#94A3B8"
                  value={authEmail}
                  onChangeText={setAuthEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                <View style={styles.passwordLabelRow}>
                  <Text style={styles.inputLabel}>{t.passwordInputLabel}</Text>
                  <TouchableOpacity onPress={() => setShowPassword((prev) => !prev)}>
                    <Text style={styles.passwordToggleText}>
                      {showPassword ? t.hidePassword : t.showPassword}
                    </Text>
                  </TouchableOpacity>
                </View>
                <TextInput
                  style={styles.sharpInput}
                  placeholder={t.passwordPlaceholder}
                  placeholderTextColor="#94A3B8"
                  value={authPassword}
                  onChangeText={setAuthPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                {authScreen === "register" && (
                  <>
                    <Text style={styles.inputLabel}>{t.confirmPasswordLabel}</Text>
                    <TextInput
                      style={styles.sharpInput}
                      placeholder={t.confirmPasswordPlaceholder}
                      placeholderTextColor="#94A3B8"
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                    <Text style={styles.authHintCaption}>{t.passwordRulesHint}</Text>
                  </>
                )}

                <TouchableOpacity
                  activeOpacity={0.88}
                  onPress={
                    authScreen === "login" ? handleLoginSubmit : handleRegisterSubmit
                  }
                  disabled={authSubmitting}
                  style={[styles.primaryGreenSubmitBtn, { marginTop: 14 }]}
                >
                  {authSubmitting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryNavySubmitText}>
                      {authScreen === "login" ? t.loginSubmitBtn : t.registerSubmitBtn}
                    </Text>
                  )}
                </TouchableOpacity>

                <View style={styles.authSwitchRow}>
                  <Text style={styles.authSwitchLabel}>
                    {authScreen === "login" ? t.noAccountText : t.haveAccountText}
                  </Text>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => {
                      setAuthScreen((prev) => (prev === "login" ? "register" : "login"));
                      setAuthPassword("");
                      setConfirmPassword("");
                    }}
                  >
                    <Text style={styles.authSwitchAction}>
                      {authScreen === "login" ? t.goRegisterBtn : t.goLoginBtn}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={[styles.sharpCard, styles.cardShadow, { marginTop: 12 }]}>
                <Text style={styles.securityBadgeTitle}>Güvenlik Katmanları Aktif</Text>
                <Text style={styles.securityBadgeBody}>{t.securityNotice}</Text>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        ) : (
          <>
            <View style={styles.topBar}>
              <View style={styles.topLeftGroup}>
                <ReceiptBadgeIcon />
                <Text style={styles.topDateText}>{topDateLabel}</Text>
              </View>

              <View style={styles.topRightGroup}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setShowTips((prev) => !prev)}
                  style={styles.topGlassIconBtn}
                >
                  <Text style={styles.topGlassIconText}>?</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setActiveTab("settings")}
                  style={styles.topGlassIconBtn}
                >
                  <Text style={{ fontSize: 16 }}>🔔</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.heroHeader}>
              <Text style={styles.heroGreeting}>
                {activeTab === "create"
                  ? editingInvoiceId
                    ? `${t.editTitlePrefix}${editingInvoiceNo}`
                    : t.createTitle
                  : activeTab === "list"
                  ? t.listTitle
                  : activeTab === "settings"
                  ? t.settingsTitle
                  : t.welcomeHome}
              </Text>

              {activeTab === "home" && (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setActiveTab("settings")}
                  style={styles.heroGearBtn}
                >
                  <Text style={styles.heroGearIcon}>⚙</Text>
                </TouchableOpacity>
              )}
            </View>

            {activeTab !== "settings" && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.cleanTabsRow}
                style={styles.cleanTabsScroll}
              >
                {[
                  { id: "week", label: t.tabWeek, active: quickFilter === "week" },
                  { id: "month", label: t.tabMonth, active: quickFilter === "month" },
                  { id: "high", label: t.tabHigh, active: quickFilter === "high" },
                  {
                    id: "favorites",
                    label: t.tabFavorites,
                    active: quickFilter === "favorites",
                  },
                  { id: "tips", label: t.tabTips, active: showTips },
                ].map((tab) => (
                  <TouchableOpacity
                    key={tab.id}
                    activeOpacity={0.75}
                    onPress={() => {
                      if (tab.id === "tips") {
                        setShowTips((prev) => !prev);
                      } else {
                        const target = tab.id as "week" | "month" | "high" | "favorites";
                        if (quickFilter === target) {
                          setQuickFilter("none");
                          setSelectedFavoriteCustomer(null);
                        } else {
                          setQuickFilter(target);
                          setSelectedFavoriteCustomer(null);
                          setActiveTab("list");
                        }
                      }
                    }}
                    style={styles.cleanTabItem}
                  >
                    <Text
                      style={[
                        styles.cleanTabText,
                        tab.active ? styles.cleanTabTextActive : styles.cleanTabTextInactive,
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            <KeyboardAvoidingView
              style={{ flex: 1 }}
              behavior={Platform.OS === "ios" ? "padding" : undefined}
            >
              <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                refreshControl={
                  activeTab === "home" || activeTab === "list" ? (
                    <RefreshControl
                      refreshing={refreshing}
                      onRefresh={() => fetchInvoices(true)}
                      tintColor="#FFFFFF"
                    />
                  ) : undefined
                }
              >
                {showTips && activeTab !== "settings" && (
                  <View style={[styles.sharpCard, styles.cardShadow, { marginBottom: 12 }]}>
                    <View style={styles.cardHeaderRow}>
                      <Text style={styles.cardSmallLabel}>{t.quickCommandsTitle}</Text>
                      <TouchableOpacity onPress={() => setShowTips(false)}>
                        <Text style={styles.linkMutedText}>{t.hide}</Text>
                      </TouchableOpacity>
                    </View>
                    <View style={styles.sampleWrap}>
                      {CREATE_SAMPLE_PROMPTS[language].map((sample, idx) => (
                        <TouchableOpacity
                          key={idx}
                          onPress={() => parseTextDirectly(sample)}
                          style={styles.sampleTag}
                        >
                          <Text style={styles.sampleTagText}>“{sample}”</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                {activeTab === "home" && (
                  <>
                    <View style={styles.bentoGridRow}>
                      <View style={[styles.bentoSquareCard, styles.cardShadow]}>
                        <Text style={styles.cardSmallLabel}>{t.voiceInvoiceLabel}</Text>
                        <Text style={styles.bentoMainQuestion}>
                          {isRecordingCreate ? t.listening : t.quickInvoiceQuestion}
                        </Text>
                        <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
                          <TouchableOpacity
                            activeOpacity={0.85}
                            onPress={
                              isRecordingCreate
                                ? stopRecordingAndParse
                                : () => startRecording("create")
                            }
                            disabled={processingVoice || isRecordingSearch}
                            style={[
                              styles.greenActionBtn,
                              isRecordingCreate && { backgroundColor: "#DC2626" },
                            ]}
                          >
                            <Text style={styles.whiteBtnText}>
                              {isRecordingCreate
                                ? t.stopAndParse
                                : processingVoice
                                ? t.processing
                                : t.createByVoice}
                            </Text>
                          </TouchableOpacity>
                        </Animated.View>
                      </View>

                      <View style={[styles.bentoSquareCard, styles.cardShadow]}>
                        <Text style={styles.cardSmallLabel}>{t.totalAmountLabel}</Text>
                        <View>
                          <Text
                            style={styles.bentoRevenueValue}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                          >
                            ₺
                            {financialSummary.totalRevenue.toLocaleString(locale, {
                              maximumFractionDigits: 0,
                            })}
                          </Text>
                          <Text style={styles.bentoSubMeta}>
                            {invoices.length} {t.invoiceWord} • {t.thisMonthPrefix}{" "}
                            {financialSummary.monthCount}
                          </Text>
                        </View>
                        <View style={styles.bentoDualBtns}>
                          <TouchableOpacity
                            activeOpacity={0.85}
                            onPress={() => {
                              resetForm();
                              setActiveTab("create");
                            }}
                            style={styles.navyMiniBtn}
                          >
                            <Text style={styles.whiteBtnText}>{t.newBtn}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            activeOpacity={0.85}
                            onPress={() => {
                              setQuickFilter("none");
                              setSelectedFavoriteCustomer(null);
                              setActiveTab("list");
                            }}
                            style={styles.greyMiniBtn}
                          >
                            <Text style={styles.darkBtnText}>{t.detailBtn}</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>

                    <View style={[styles.sharpCard, styles.cardShadow, { marginTop: 12 }]}>
                      <View style={styles.cardHeaderRow}>
                        <Text style={styles.cardSmallLabel}>{t.recentInvoicesTitle}</Text>
                        <TouchableOpacity
                          activeOpacity={0.8}
                          onPress={() => {
                            resetForm();
                            setActiveTab("create");
                          }}
                          style={styles.plusCircleBtn}
                        >
                          <Text style={styles.plusCircleText}>+</Text>
                        </TouchableOpacity>
                      </View>

                      {loadingList ? (
                        <ActivityIndicator color="#142B50" style={{ marginVertical: 20 }} />
                      ) : invoices.length === 0 ? (
                        <Text style={styles.emptyCardText}>{t.noInvoicesYet}</Text>
                      ) : (
                        invoices.slice(0, 3).map((inv) => {
                          const isChecked = !!checkedInvoiceIds[inv.id];
                          return (
                            <View key={inv.id} style={styles.todoInvoiceRow}>
                              <TouchableOpacity
                                activeOpacity={0.7}
                                onPress={() => toggleInvoiceCheck(inv.id)}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                style={[
                                  styles.statusCheckDot,
                                  isChecked
                                    ? styles.statusCheckDotFilled
                                    : styles.statusCheckDotEmpty,
                                ]}
                              >
                                {isChecked && <Text style={styles.checkTickText}>✓</Text>}
                              </TouchableOpacity>

                              <TouchableOpacity
                                activeOpacity={0.75}
                                onPress={() => setSelectedInvoice(inv)}
                                style={{
                                  flex: 1,
                                  flexDirection: "row",
                                  alignItems: "center",
                                  gap: 8,
                                }}
                              >
                                <View style={{ flex: 1 }}>
                                  <Text style={styles.todoRowTitle} numberOfLines={1}>
                                    {inv.customer_name} —{" "}
                                    {inv.items?.[0]?.description || inv.invoice_no}
                                  </Text>
                                  <Text style={styles.todoRowSub}>
                                    {inv.invoice_no} • {inv.issue_date}
                                  </Text>
                                </View>

                                <Text style={styles.todoRowAmount}>
                                  ₺
                                  {inv.total_amount.toLocaleString(locale, {
                                    maximumFractionDigits: 0,
                                  })}
                                </Text>
                              </TouchableOpacity>
                            </View>
                          );
                        })
                      )}

                      {invoices.length > 3 && (
                        <TouchableOpacity
                          onPress={() => {
                            setQuickFilter("none");
                            setActiveTab("list");
                          }}
                          style={styles.seeMoreRow}
                        >
                          <Text style={styles.seeMoreText}>
                            {t.seeAllInvoices} ({invoices.length}) →
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </>
                )}

                {activeTab === "create" && (
                  <View>
                    <View style={[styles.sharpCard, styles.cardShadow, { marginBottom: 12 }]}>
                      <View style={styles.cardHeaderRow}>
                        <Text style={styles.cardSmallLabel}>
                          {editingInvoiceId
                            ? `${t.editInvoiceTitlePrefix} (${editingInvoiceNo})`
                            : t.manualEntryTitle}
                        </Text>
                        {(customerName || transcript || editingInvoiceId) && (
                          <TouchableOpacity onPress={resetForm}>
                            <Text style={styles.dangerLink}>{t.clearForm}</Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      {transcript ? (
                        <View style={styles.transcriptBox}>
                          <Text style={styles.transcriptText}>“{transcript}”</Text>
                        </View>
                      ) : null}

                      <Text style={styles.inputLabel}>{t.customerLabel}</Text>
                      <TextInput
                        style={styles.sharpInput}
                        placeholder={t.customerPlaceholder}
                        placeholderTextColor="#94A3B8"
                        value={customerName}
                        onChangeText={setCustomerName}
                      />

                      {recentCustomers.length > 0 && (
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={styles.chipsRow}
                        >
                          {recentCustomers.map((cust) => {
                            const selected = customerName === cust;
                            return (
                              <TouchableOpacity
                                key={cust}
                                onPress={() => setCustomerName(cust)}
                                style={[
                                  styles.customerTag,
                                  selected && { backgroundColor: VOICE_GREEN },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.customerTagText,
                                    selected && { color: "#FFFFFF" },
                                  ]}
                                >
                                  {cust}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>
                      )}

                      <View style={[styles.twoColRow, { marginTop: 10 }]}>
                        <View style={{ flex: 1.4 }}>
                          <Text style={styles.inputLabel}>{t.dateLabel}</Text>
                          <TextInput
                            style={styles.sharpInput}
                            value={issueDate}
                            onChangeText={setIssueDate}
                            placeholder="YYYY-MM-DD"
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.inputLabel}>{t.vatLabel}</Text>
                          <TextInput
                            style={styles.sharpInput}
                            keyboardType="numeric"
                            value={vatRate}
                            onChangeText={setVatRate}
                          />
                        </View>
                      </View>
                    </View>

                    <View style={[styles.sharpCard, styles.cardShadow, { marginBottom: 12 }]}>
                      <View style={styles.cardHeaderRow}>
                        <Text style={styles.cardSmallLabel}>
                          {t.itemsTitle} ({items.length})
                        </Text>
                        <TouchableOpacity onPress={addNewItemRow} style={styles.plusCircleBtn}>
                          <Text style={styles.plusCircleText}>+</Text>
                        </TouchableOpacity>
                      </View>

                      {items.map((item, idx) => (
                        <View key={item.key} style={styles.itemBox}>
                          <View style={styles.itemBoxTop}>
                            <Text style={styles.itemIndexText}>
                              {t.itemHashPrefix}
                              {idx + 1}
                            </Text>
                            {items.length > 1 && (
                              <TouchableOpacity onPress={() => removeItemRow(item.key)}>
                                <Text style={styles.dangerLink}>{t.deleteWord}</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                          <TextInput
                            style={styles.sharpInput}
                            placeholder={t.itemDescPlaceholder}
                            placeholderTextColor="#94A3B8"
                            value={item.description}
                            onChangeText={(v) => updateItemField(item.key, "description", v)}
                          />
                          <View style={[styles.twoColRow, { marginTop: 8 }]}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.miniCaption}>{t.qtyLabel}</Text>
                              <TextInput
                                style={styles.sharpInput}
                                keyboardType="numeric"
                                value={item.quantity}
                                onChangeText={(v) => updateItemField(item.key, "quantity", v)}
                              />
                            </View>
                            <View style={{ flex: 1.6 }}>
                              <Text style={styles.miniCaption}>{t.unitPriceLabel}</Text>
                              <TextInput
                                style={styles.sharpInput}
                                keyboardType="numeric"
                                placeholder="0.00"
                                placeholderTextColor="#94A3B8"
                                value={item.unit_price}
                                onChangeText={(v) => updateItemField(item.key, "unit_price", v)}
                              />
                            </View>
                          </View>
                        </View>
                      ))}

                      <View style={styles.totalsDivider}>
                        <View style={styles.sumRow}>
                          <Text style={styles.sumLbl}>{t.subtotalLabel}</Text>
                          <Text style={styles.sumVal}>₺{totals.subtotal.toFixed(2)}</Text>
                        </View>
                        <View style={styles.sumRow}>
                          <Text style={styles.sumLbl}>
                            {t.vatSummaryPrefix}
                            {vatRate || 0})
                          </Text>
                          <Text style={styles.sumVal}>₺{totals.vatAmount.toFixed(2)}</Text>
                        </View>
                        <View style={[styles.sumRow, { marginTop: 4 }]}>
                          <Text style={styles.sumTotalLbl}>{t.grandTotalLabel}</Text>
                          <Text style={styles.sumTotalVal}>₺{totals.grandTotal.toFixed(2)}</Text>
                        </View>
                      </View>

                      <TouchableOpacity
                        activeOpacity={0.88}
                        onPress={handleSaveInvoice}
                        disabled={savingInvoice}
                        style={styles.primaryGreenSubmitBtn}
                      >
                        <Text style={styles.primaryNavySubmitText}>
                          {savingInvoice
                            ? t.saving
                            : editingInvoiceId
                            ? t.saveChanges
                            : t.createInvoiceBtn}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                {activeTab === "list" && (
                  <View>
                    <View style={[styles.floatingAskRow, { marginBottom: 12 }]}>
                      <View style={[styles.askInputBox, styles.cardShadow]}>
                        <TextInput
                          style={styles.askTextInput}
                          placeholder={t.searchPlaceholder}
                          placeholderTextColor="#64748B"
                          value={searchQuery}
                          onChangeText={setSearchQuery}
                          onSubmitEditing={() => executeSmartSearch(searchQuery)}
                          returnKeyType="search"
                        />
                        {searchQuery.length > 0 && (
                          <TouchableOpacity
                            onPress={() => {
                              setSearchQuery("");
                              setQuickFilter("none");
                              setSelectedFavoriteCustomer(null);
                              fetchInvoices();
                            }}
                            style={{ paddingHorizontal: 6 }}
                          >
                            <Text style={{ color: "#64748B", fontWeight: "700" }}>✕</Text>
                          </TouchableOpacity>
                        )}
                        {searching && <ActivityIndicator size="small" color="#142B50" />}
                      </View>

                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={
                          isRecordingSearch
                            ? stopRecordingAndSearch
                            : () => startRecording("search")
                        }
                        disabled={processingSearchVoice || isRecordingCreate}
                        style={[styles.askOrbSquareBtn, styles.cardShadow]}
                      >
                        <LinearGradient
                          colors={
                            isRecordingSearch
                              ? ["#DC2626", "#991B1B"]
                              : [VOICE_GREEN, "#1E4D20"]
                          }
                          style={styles.askOrbInner}
                        >
                          <Text style={{ fontSize: 16 }}>
                            {isRecordingSearch ? "⏹" : "🎙"}
                          </Text>
                        </LinearGradient>
                      </TouchableOpacity>
                    </View>

                    <View style={[styles.sharpCard, styles.cardShadow, { marginBottom: 12 }]}>
                      <View style={styles.cardHeaderRow}>
                        <Text style={styles.cardSmallLabel}>{t.detailedSummaryTitle}</Text>
                        <Text style={styles.badgePill}>
                          {activeFilterSummary.count} {t.recordsSuffix}
                        </Text>
                      </View>

                      <Text style={styles.wideTotalAmount}>
                        ₺
                        {activeFilterSummary.totalRevenue.toLocaleString(locale, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </Text>
                      <Text style={styles.wideTotalCaption}>{activeFilterSummary.caption}</Text>

                      <View style={styles.detailStatsGrid}>
                        <View style={styles.detailStatBox}>
                          <Text style={styles.detailStatLabel}>{t.exclVatLabel}</Text>
                          <Text style={styles.detailStatValue}>
                            ₺
                            {activeFilterSummary.totalSubtotal.toLocaleString(locale, {
                              maximumFractionDigits: 0,
                            })}
                          </Text>
                        </View>
                        <View style={styles.detailStatBox}>
                          <Text style={styles.detailStatLabel}>{t.totalVatLabel}</Text>
                          <Text style={styles.detailStatValue}>
                            ₺
                            {activeFilterSummary.totalVat.toLocaleString(locale, {
                              maximumFractionDigits: 0,
                            })}
                          </Text>
                        </View>
                      </View>

                      <View style={[styles.detailStatsGrid, { marginTop: 8 }]}>
                        <View style={styles.detailStatBox}>
                          <Text style={styles.detailStatLabel}>{t.avgInvoiceLabel}</Text>
                          <Text style={styles.detailStatValue}>
                            ₺
                            {activeFilterSummary.avgAmount.toLocaleString(locale, {
                              maximumFractionDigits: 0,
                            })}
                          </Text>
                        </View>
                        <View style={styles.detailStatBox}>
                          <Text style={styles.detailStatLabel}>{t.topCustomerLabel}</Text>
                          <Text style={styles.detailStatValue} numberOfLines={1}>
                            {activeFilterSummary.topEarner
                              ? `${activeFilterSummary.topEarner.name} (₺${activeFilterSummary.topEarner.total.toLocaleString(
                                  locale,
                                  { maximumFractionDigits: 0 }
                                )})`
                              : "-"}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {quickFilter === "favorites" && favoriteCustomersList.length > 0 && (
                      <View style={[styles.sharpCard, styles.cardShadow, { marginBottom: 12 }]}>
                        <Text style={[styles.cardSmallLabel, { marginBottom: 8 }]}>
                          {t.favCustomersTitle}
                        </Text>
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={{ gap: 8 }}
                        >
                          {favoriteCustomersList.map((fav) => {
                            const isSelected = selectedFavoriteCustomer === fav.name;
                            return (
                              <TouchableOpacity
                                key={fav.name}
                                onPress={() =>
                                  setSelectedFavoriteCustomer(isSelected ? null : fav.name)
                                }
                                style={[
                                  styles.favCustomerCard,
                                  isSelected && { backgroundColor: "#142B50" },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.favCustomerName,
                                    isSelected && { color: "#FFFFFF" },
                                  ]}
                                >
                                  {fav.name}
                                </Text>
                                <Text
                                  style={[
                                    styles.favCustomerMeta,
                                    isSelected && { color: "#CBD5E1" },
                                  ]}
                                >
                                  {fav.count} {t.invoiceWord} • ₺
                                  {fav.total.toLocaleString(locale, {
                                    maximumFractionDigits: 0,
                                  })}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>
                      </View>
                    )}

                    <View style={[styles.sharpCard, styles.cardShadow]}>
                      <View style={styles.cardHeaderRow}>
                        <Text style={styles.cardSmallLabel}>{activeListTitle}</Text>

                        {(quickFilter !== "none" || searchQuery.trim().length > 0) && (
                          <TouchableOpacity
                            onPress={() => {
                              setQuickFilter("none");
                              setSelectedFavoriteCustomer(null);
                              setSearchQuery("");
                              fetchInvoices();
                            }}
                          >
                            <Text style={styles.linkMutedText}>{t.resetFilter}</Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      {loadingList ? (
                        <ActivityIndicator color="#142B50" style={{ marginVertical: 20 }} />
                      ) : filteredInvoices.length === 0 ? (
                        <Text style={styles.emptyCardText}>{t.noMatchingInvoices}</Text>
                      ) : (
                        filteredInvoices.map((inv) => {
                          const isChecked = !!checkedInvoiceIds[inv.id];
                          return (
                            <View key={inv.id} style={styles.todoInvoiceRow}>
                              <TouchableOpacity
                                activeOpacity={0.7}
                                onPress={() => toggleInvoiceCheck(inv.id)}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                style={[
                                  styles.statusCheckDot,
                                  isChecked
                                    ? styles.statusCheckDotFilled
                                    : styles.statusCheckDotEmpty,
                                ]}
                              >
                                {isChecked && <Text style={styles.checkTickText}>✓</Text>}
                              </TouchableOpacity>

                              <TouchableOpacity
                                activeOpacity={0.75}
                                onPress={() => setSelectedInvoice(inv)}
                                style={{
                                  flex: 1,
                                  flexDirection: "row",
                                  alignItems: "center",
                                  gap: 8,
                                }}
                              >
                                <View style={{ flex: 1 }}>
                                  <Text style={styles.todoRowTitle} numberOfLines={1}>
                                    {inv.customer_name} —{" "}
                                    {inv.items?.[0]?.description || inv.invoice_no}
                                  </Text>
                                  <Text style={styles.todoRowSub}>
                                    {inv.invoice_no} • {inv.issue_date} • {t.vatSummaryPrefix}
                                    {inv.vat_rate})
                                  </Text>
                                </View>

                                <Text style={styles.todoRowAmount}>
                                  ₺
                                  {inv.total_amount.toLocaleString(locale, {
                                    maximumFractionDigits: 0,
                                  })}
                                </Text>
                              </TouchableOpacity>
                            </View>
                          );
                        })
                      )}
                    </View>
                  </View>
                )}

                {activeTab === "settings" && (
                  <View>
                    {currentUser && (
                      <View style={[styles.sharpCard, styles.cardShadow, { marginBottom: 12 }]}>
                        <Text style={styles.settingsSectionTitle}>Aktif Hesap</Text>
                        <View style={styles.supportInfoRow}>
                          <Text style={styles.supportLabel}>Kullanıcı</Text>
                          <Text style={styles.supportValue}>{currentUser.fullName}</Text>
                        </View>
                        <View
                          style={[
                            styles.supportInfoRow,
                            { borderBottomWidth: 0, paddingBottom: 0 },
                          ]}
                        >
                          <Text style={styles.supportLabel}>{t.emailLabel}</Text>
                          <Text style={styles.supportValue}>{currentUser.email}</Text>
                        </View>
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={handleLogout}
                          style={styles.logoutDangerBtn}
                        >
                          <Text style={styles.logoutDangerText}>{t.logoutBtn}</Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    <View style={[styles.sharpCard, styles.cardShadow, { marginBottom: 12 }]}>
                      <Text style={styles.settingsSectionTitle}>{t.languageSectionTitle}</Text>
                      <View style={styles.langToggleRow}>
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => setLanguage("tr")}
                          style={[
                            styles.langOptionBtn,
                            language === "tr" && styles.langOptionBtnActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.langOptionText,
                              language === "tr" && styles.langOptionTextActive,
                            ]}
                          >
                            {t.turkish}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => setLanguage("en")}
                          style={[
                            styles.langOptionBtn,
                            language === "en" && styles.langOptionBtnActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.langOptionText,
                              language === "en" && styles.langOptionTextActive,
                            ]}
                          >
                            {t.english}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    <View style={[styles.sharpCard, styles.cardShadow, { marginBottom: 12 }]}>
                      <Text style={styles.settingsSectionTitle}>{t.supportSectionTitle}</Text>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={handleEmailSupport}
                        style={styles.supportInfoRow}
                      >
                        <Text style={styles.supportLabel}>{t.emailLabel}</Text>
                        <Text style={styles.supportValue}>{SUPPORT_EMAIL}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={handleCallSupport}
                        style={[
                          styles.supportInfoRow,
                          { borderBottomWidth: 0, paddingBottom: 0 },
                        ]}
                      >
                        <Text style={styles.supportLabel}>{t.phoneLabel}</Text>
                        <Text style={styles.supportValue}>{SUPPORT_PHONE}</Text>
                      </TouchableOpacity>
                    </View>

                    <View style={[styles.sharpCard, styles.cardShadow, { marginBottom: 12 }]}>
                      <Text style={styles.settingsSectionTitle}>{t.aboutSectionTitle}</Text>
                      <Text style={styles.aboutDescription}>{t.aboutDescription}</Text>
                      <View style={styles.aboutMetaRow}>
                        <Text style={styles.aboutMetaKey}>{t.appNameLabel}</Text>
                        <Text style={styles.aboutMetaVal}>{t.appNameValue}</Text>
                      </View>
                      <View
                        style={[
                          styles.aboutMetaRow,
                          { borderBottomWidth: 0, paddingBottom: 0 },
                        ]}
                      >
                        <Text style={styles.aboutMetaKey}>{t.versionLabel}</Text>
                        <Text style={styles.aboutMetaVal}>1.0.0</Text>
                      </View>
                    </View>

                    <View style={[styles.sharpCard, styles.cardShadow]}>
                      <Text style={styles.settingsSectionTitle}>{t.serverSectionTitle}</Text>
                      <Text style={styles.inputLabel}>{t.apiUrlLabel}</Text>
                      <TextInput
                        style={styles.sharpInput}
                        value={apiBaseUrl}
                        onChangeText={setApiBaseUrl}
                        autoCapitalize="none"
                      />
                      <Text style={styles.inputLabel}>X-API-Key</Text>
                      <TextInput
                        style={styles.sharpInput}
                        value={apiKey}
                        onChangeText={setApiKey}
                        autoCapitalize="none"
                        secureTextEntry
                        placeholder={t.apiKeyPlaceholder}
                      />
                      <TouchableOpacity
                        onPress={saveServerSettings}
                        style={[styles.primaryNavySubmitBtn, { marginTop: 14 }]}
                      >
                        <Text style={styles.primaryNavySubmitText}>{t.saveAndRefresh}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </ScrollView>
            </KeyboardAvoidingView>

            {!isKeyboardVisible && (
              <View style={styles.bottomNavBar}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setActiveTab("home")}
                  style={styles.bottomNavItem}
                >
                  <Text
                    style={[
                      styles.bottomNavIcon,
                      { color: activeTab === "home" ? "#10213A" : "#8A94A6" },
                    ]}
                  >
                    ⌂
                  </Text>
                  <Text
                    style={[
                      styles.bottomNavLabel,
                      { color: activeTab === "home" ? "#10213A" : "#8A94A6" },
                    ]}
                  >
                    {t.navHome}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    resetForm();
                    setActiveTab("create");
                  }}
                  style={styles.bottomNavItem}
                >
                  <Text
                    style={[
                      styles.bottomNavIcon,
                      { color: activeTab === "create" ? "#10213A" : "#8A94A6" },
                    ]}
                  >
                    ＋
                  </Text>
                  <Text
                    style={[
                      styles.bottomNavLabel,
                      { color: activeTab === "create" ? "#10213A" : "#8A94A6" },
                    ]}
                  >
                    {t.navCreate}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setActiveTab("list")}
                  style={styles.bottomNavItem}
                >
                  <Text
                    style={[
                      styles.bottomNavIcon,
                      { color: activeTab === "list" ? "#10213A" : "#8A94A6" },
                    ]}
                  >
                    ☰
                  </Text>
                  <Text
                    style={[
                      styles.bottomNavLabel,
                      { color: activeTab === "list" ? "#10213A" : "#8A94A6" },
                    ]}
                  >
                    {t.navInvoices}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => setActiveTab("settings")}
                  style={styles.bottomNavItem}
                >
                  <Text
                    style={[
                      styles.bottomNavIcon,
                      { color: activeTab === "settings" ? "#10213A" : "#8A94A6" },
                    ]}
                  >
                    ⚙
                  </Text>
                  <Text
                    style={[
                      styles.bottomNavLabel,
                      { color: activeTab === "settings" ? "#10213A" : "#8A94A6" },
                    ]}
                  >
                    {t.navSettings}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <Modal
              visible={selectedInvoice !== null}
              transparent
              animationType="slide"
              onRequestClose={() => setSelectedInvoice(null)}
            >
              <Pressable style={styles.modalBackdrop} onPress={() => setSelectedInvoice(null)}>
                <Pressable style={styles.modalSheet} onPress={() => {}}>
                  <View style={styles.modalHandle} />
                  {selectedInvoice && (
                    <ScrollView showsVerticalScrollIndicator={false}>
                      <View style={styles.cardHeaderRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.modalInvNo}>{selectedInvoice.invoice_no}</Text>
                          <Text style={styles.modalCustomer}>
                            {selectedInvoice.customer_name}
                          </Text>
                        </View>
                        <TouchableOpacity
                          onPress={() => setSelectedInvoice(null)}
                          style={styles.plusCircleBtn}
                        >
                          <Text style={styles.plusCircleText}>✕</Text>
                        </TouchableOpacity>
                      </View>

                      <Text style={styles.modalDateSub}>
                        {t.modalDatePrefix} {selectedInvoice.issue_date} • {t.modalVatPrefix}
                        {selectedInvoice.vat_rate}
                      </Text>

                      {selectedInvoice.items?.map((it, idx) => (
                        <View key={idx} style={styles.modalItemRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.modalItemTitle}>{it.description}</Text>
                            <Text style={styles.modalItemQty}>
                              {it.quantity} × ₺{it.unit_price}
                            </Text>
                          </View>
                          <Text style={styles.modalItemTotal}>
                            ₺
                            {(it.line_total ?? it.quantity * it.unit_price).toLocaleString(
                              locale,
                              { minimumFractionDigits: 2 }
                            )}
                          </Text>
                        </View>
                      ))}

                      <View style={styles.totalsDivider}>
                        <View style={styles.sumRow}>
                          <Text style={styles.sumTotalLbl}>{t.grandTotalLabel}</Text>
                          <Text style={styles.sumTotalVal}>
                            ₺
                            {selectedInvoice.total_amount.toLocaleString(locale, {
                              minimumFractionDigits: 2,
                            })}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.modalBtnRow}>
                        <TouchableOpacity
                          onPress={() => startEditingInvoice(selectedInvoice)}
                          style={[styles.modalActionBtn, { backgroundColor: VOICE_GREEN }]}
                        >
                          <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>{t.editBtn}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleShareInvoice(selectedInvoice)}
                          style={[styles.modalActionBtn, { backgroundColor: "#142B50" }]}
                        >
                          <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>{t.shareBtn}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleDeleteInvoice(selectedInvoice)}
                          style={[styles.modalActionBtn, { backgroundColor: "#FEE2E2" }]}
                        >
                          <Text style={{ color: "#DC2626", fontWeight: "700" }}>{t.deleteBtn}</Text>
                        </TouchableOpacity>
                      </View>
                    </ScrollView>
                  )}
                </Pressable>
              </Pressable>
            </Modal>
          </>
        )}
      </SafeAreaView>
    </LinearGradient>
  );
}

const STATUS_OFFSET = Platform.OS === "android" ? (StatusBar.currentHeight || 28) + 8 : 8;

const styles = StyleSheet.create({
  screenGradient: {
    flex: 1,
  },
  safe: {
    flex: 1,
    backgroundColor: "transparent",
  },
  authBootContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  authScrollContent: {
    paddingHorizontal: 18,
    paddingTop: STATUS_OFFSET,
    paddingBottom: 28,
  },
  authTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  authLangMiniRow: {
    flexDirection: "row",
    gap: 6,
  },
  authLangPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
  },
  authLangPillActive: {
    backgroundColor: VOICE_GREEN,
  },
  authLangPillText: {
    color: "#DCE6F5",
    fontSize: 11,
    fontWeight: "700",
  },
  authLangPillTextActive: {
    color: "#FFFFFF",
  },
  authSubtitleText: {
    color: "rgba(220, 230, 245, 0.8)",
    fontSize: 13,
    marginTop: 6,
  },
  passwordLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 6,
    marginBottom: 6,
  },
  passwordToggleText: {
    fontSize: 12,
    fontWeight: "700",
    color: VOICE_GREEN,
  },
  authHintCaption: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 6,
    lineHeight: 16,
  },
  authSwitchRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: 14,
  },
  authSwitchLabel: {
    fontSize: 12,
    color: "#64748B",
  },
  authSwitchAction: {
    fontSize: 13,
    fontWeight: "800",
    color: "#142B50",
  },
  securityBadgeTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#10213A",
    marginBottom: 4,
  },
  securityBadgeBody: {
    fontSize: 12,
    color: "#526077",
    lineHeight: 17,
  },
  logoutDangerBtn: {
    marginTop: 12,
    backgroundColor: "#FEE2E2",
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
  },
  logoutDangerText: {
    color: "#DC2626",
    fontSize: 13,
    fontWeight: "700",
  },
  cardShadow: {
    shadowColor: "#061124",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 5,
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingTop: STATUS_OFFSET,
    paddingBottom: 8,
  },
  topLeftGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  receiptIconWrapper: {
    width: 38,
    height: 36,
    justifyContent: "center",
  },
  receiptTopRollBack: {
    position: "absolute",
    top: 2,
    left: 2,
    width: 11,
    height: 8,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 4,
    backgroundColor: "#BACBE0",
  },
  receiptMainSheet: {
    position: "absolute",
    top: 2,
    left: 6,
    width: 19,
    height: 26,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 5,
    borderBottomLeftRadius: 8,
    paddingHorizontal: 3,
    paddingTop: 3.5,
    gap: 2,
    transform: [{ skewX: "7deg" }],
    shadowColor: "#091936",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 3,
    elevation: 2,
  },
  receiptHeaderBar: {
    height: 3,
    width: 13,
    borderRadius: 1,
    backgroundColor: "#0D2348",
  },
  receiptRule: {
    height: 1,
    width: 13,
    backgroundColor: "#0D2348",
    opacity: 0.75,
  },
  receiptLineRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  receiptLineLeft: {
    height: 1.7,
    borderRadius: 1,
    backgroundColor: "#0D2348",
  },
  receiptLineRight: {
    width: 2.5,
    height: 1.7,
    borderRadius: 1,
    backgroundColor: "#0D2348",
  },
  receiptBottomWaveBack: {
    position: "absolute",
    bottom: 2,
    left: 11,
    width: 15,
    height: 8,
    borderBottomLeftRadius: 7,
    borderBottomRightRadius: 6,
    backgroundColor: "#B8C9DF",
  },
  receiptBottomWaveFront: {
    position: "absolute",
    bottom: 3,
    left: 15,
    width: 20,
    height: 7.5,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 5,
    borderBottomRightRadius: 6,
    transform: [{ skewX: "-14deg" }],
    borderTopWidth: 1,
    borderTopColor: "#DCE7F4",
  },
  topDateText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#DCE6F5",
  },
  topRightGroup: {
    flexDirection: "row",
    gap: 8,
  },
  topGlassIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  topGlassIconText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  heroHeader: {
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 10,
    position: "relative",
  },
  heroGreeting: {
    fontSize: 28,
    fontWeight: "700",
    color: "#FFFFFF",
    lineHeight: 34,
    letterSpacing: -0.4,
  },
  heroGearBtn: {
    position: "absolute",
    right: 18,
    top: 28,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroGearIcon: {
    color: "#FFFFFF",
    fontSize: 18,
  },
  cleanTabsScroll: {
    flexGrow: 0,
    marginBottom: 8,
  },
  cleanTabsRow: {
    paddingHorizontal: 18,
    gap: 18,
  },
  cleanTabItem: {
    paddingVertical: 4,
  },
  cleanTabText: {
    fontSize: 14,
  },
  cleanTabTextActive: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  cleanTabTextInactive: {
    color: "rgba(220, 230, 245, 0.72)",
    fontWeight: "500",
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 16,
  },
  bentoGridRow: {
    flexDirection: "row",
    gap: 12,
  },
  bentoSquareCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 15,
    minHeight: 164,
    justifyContent: "space-between",
  },
  cardSmallLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#526077",
  },
  bentoMainQuestion: {
    fontSize: 17,
    fontWeight: "700",
    color: "#10213A",
    lineHeight: 22,
    marginVertical: 8,
  },
  greenActionBtn: {
    alignSelf: "flex-start",
    backgroundColor: VOICE_GREEN,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  bentoRevenueValue: {
    fontSize: 21,
    fontWeight: "800",
    color: "#10213A",
  },
  bentoSubMeta: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
  },
  bentoDualBtns: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  navyMiniBtn: {
    backgroundColor: "#142B50",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  greyMiniBtn: {
    backgroundColor: "#EFF3F8",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  whiteBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  darkBtnText: {
    color: "#10213A",
    fontSize: 12,
    fontWeight: "600",
  },
  sharpCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 15,
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  plusCircleBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#EFF3F8",
    alignItems: "center",
    justifyContent: "center",
  },
  plusCircleText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#10213A",
  },
  todoInvoiceRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    gap: 10,
  },
  statusCheckDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  statusCheckDotFilled: {
    backgroundColor: VOICE_GREEN,
  },
  statusCheckDotEmpty: {
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
  },
  checkTickText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
  },
  todoRowTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#10213A",
  },
  todoRowSub: {
    fontSize: 11,
    color: "#8A94A6",
    marginTop: 1,
  },
  todoRowAmount: {
    fontSize: 13,
    fontWeight: "700",
    color: "#10213A",
  },
  seeMoreRow: {
    paddingTop: 10,
    alignItems: "center",
  },
  seeMoreText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#142B50",
  },
  emptyCardText: {
    fontSize: 13,
    color: "#64748B",
    paddingVertical: 10,
  },
  floatingAskRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  askInputBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
  },
  askTextInput: {
    flex: 1,
    fontSize: 13,
    color: "#10213A",
  },
  askOrbSquareBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    padding: 5,
  },
  askOrbInner: {
    flex: 1,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  badgePill: {
    backgroundColor: "#EFF3F8",
    color: "#142B50",
    fontSize: 11,
    fontWeight: "700",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
  },
  wideTotalAmount: {
    fontSize: 28,
    fontWeight: "800",
    color: "#10213A",
    letterSpacing: -0.5,
  },
  wideTotalCaption: {
    fontSize: 12,
    color: "#64748B",
    marginBottom: 12,
  },
  detailStatsGrid: {
    flexDirection: "row",
    gap: 8,
  },
  detailStatBox: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  detailStatLabel: {
    fontSize: 11,
    color: "#64748B",
    marginBottom: 2,
  },
  detailStatValue: {
    fontSize: 14,
    fontWeight: "700",
    color: "#10213A",
  },
  favCustomerCard: {
    backgroundColor: "#EFF3F8",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  favCustomerName: {
    fontSize: 13,
    fontWeight: "700",
    color: "#10213A",
  },
  favCustomerMeta: {
    fontSize: 11,
    color: "#526077",
    marginTop: 2,
  },
  settingsSectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#10213A",
    marginBottom: 6,
  },
  langToggleRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  langOptionBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: "#EFF3F8",
    alignItems: "center",
  },
  langOptionBtnActive: {
    backgroundColor: VOICE_GREEN,
  },
  langOptionText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#10213A",
  },
  langOptionTextActive: {
    color: "#FFFFFF",
  },
  supportInfoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  supportLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#64748B",
  },
  supportValue: {
    fontSize: 13,
    fontWeight: "700",
    color: "#142B50",
  },
  aboutDescription: {
    fontSize: 12,
    color: "#526077",
    lineHeight: 18,
    marginBottom: 8,
  },
  aboutMetaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  aboutMetaKey: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "600",
  },
  aboutMetaVal: {
    fontSize: 12,
    color: "#10213A",
    fontWeight: "700",
  },
  bottomNavBar: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    paddingTop: 8,
    paddingBottom: Platform.OS === "ios" ? 10 : 12,
    paddingHorizontal: 12,
  },
  bottomNavItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  bottomNavIcon: {
    fontSize: 18,
    fontWeight: "700",
  },
  bottomNavLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  transcriptBox: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#EFF3F8",
    padding: 10,
    borderRadius: 10,
    marginBottom: 6,
    gap: 8,
  },
  transcriptText: {
    flex: 1,
    fontSize: 12,
    color: "#142B50",
    fontStyle: "italic",
  },
  dangerLink: {
    fontSize: 12,
    fontWeight: "700",
    color: "#DC2626",
  },
  linkMutedText: {
    fontSize: 12,
    color: "#142B50",
    fontWeight: "600",
  },
  sampleWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  sampleTag: {
    backgroundColor: "#F3F5F8",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  sampleTagText: {
    fontSize: 11,
    color: "#10213A",
    fontWeight: "600",
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
    marginBottom: 6,
    marginTop: 6,
  },
  sharpInput: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: "#10213A",
  },
  chipsRow: {
    gap: 6,
    paddingTop: 8,
  },
  customerTag: {
    backgroundColor: "#EFF3F8",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  customerTagText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#10213A",
  },
  twoColRow: {
    flexDirection: "row",
    gap: 10,
  },
  itemBox: {
    backgroundColor: "#F8FAFC",
    borderRadius: 11,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  itemBoxTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  itemIndexText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#142B50",
  },
  miniCaption: {
    fontSize: 11,
    color: "#64748B",
    marginBottom: 3,
  },
  totalsDivider: {
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    paddingTop: 10,
    marginTop: 6,
  },
  sumRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  sumLbl: {
    fontSize: 12,
    color: "#64748B",
  },
  sumVal: {
    fontSize: 12,
    fontWeight: "600",
    color: "#10213A",
  },
  sumTotalLbl: {
    fontSize: 14,
    fontWeight: "700",
    color: "#10213A",
  },
  sumTotalVal: {
    fontSize: 16,
    fontWeight: "800",
    color: "#142B50",
  },
  primaryGreenSubmitBtn: {
    backgroundColor: VOICE_GREEN,
    borderRadius: 11,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 10,
  },
  primaryNavySubmitBtn: {
    backgroundColor: "#142B50",
    borderRadius: 11,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 10,
  },
  primaryNavySubmitText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(6, 16, 32, 0.55)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 20,
    maxHeight: "82%",
  },
  modalHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginBottom: 14,
  },
  modalInvNo: {
    fontSize: 12,
    fontWeight: "700",
    color: VOICE_GREEN,
  },
  modalCustomer: {
    fontSize: 20,
    fontWeight: "700",
    color: "#10213A",
  },
  modalDateSub: {
    fontSize: 12,
    color: "#64748B",
    marginBottom: 12,
  },
  modalItemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    padding: 12,
    borderRadius: 10,
    marginBottom: 6,
  },
  modalItemTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#10213A",
  },
  modalItemQty: {
    fontSize: 11,
    color: "#64748B",
  },
  modalItemTotal: {
    fontSize: 14,
    fontWeight: "700",
    color: "#10213A",
  },
  modalBtnRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 14,
  },
  modalActionBtn: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
});
