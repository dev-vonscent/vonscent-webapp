"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Truck,
  ShieldCheck,
  ShoppingCart,
  Clock,
  Loader2,
  UserRound,
  Bookmark,
  Trash2,
  ChevronDown,
  Package,
  Gift,
  CheckCircle2,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/shared/loading-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Field, useFieldProps } from "@/components/ui/field";
import { FieldError } from "@/components/ui/form-field";
import { Card, CardContent } from "@/components/ui/card";
import {
  usedGoodsConsentText,
  usedGoodsItemLabel,
} from "@/features/extras/lib/consent";
import { Checkbox } from "@/components/ui/checkbox";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { checkoutSchema } from "@/lib/validators/order";
import type { ServerTotals } from "@/features/checkout/place-order-result";
import { numAblative } from "@/lib/mn-grammar";
import { cn } from "@/lib/utils";
import {
  SHIPPING_ZONES,
  SUPPORT_HOURS,
  SUPPORT_PHONE,
  USED_GOODS_CONSENT_LABEL,
  type ShippingZoneConfig,
} from "@/lib/constants";
import { giftSlotsFor } from "@/lib/gift";
import { useClaimBottomBar } from "@/components/shared/bottom-nav-store";
import { GiftSamplePicker } from "@/features/checkout/components/gift-sample-picker";
import { CheckoutPrize } from "@/features/lucky-wheel/components/checkout-prize";
import { GRAND_PRIZES_KEY } from "@/features/lucky-wheel/use-wheel";
import { useFeatureFlag } from "@/components/feature-flags";
import { CheckoutGiftWrap } from "@/features/extras/components/checkout-gift-wrap";
import {
  CheckoutPackaging,
  type SelectedPackaging,
} from "@/features/packaging/components/checkout-packaging";
import { canWrapOrder } from "@/features/packaging/wrappable";
import { useGiftPool } from "@/features/gifts/use-gift-pool";
import { MAX_PREORDER_DAYS, formatDeliveryDay, ubDayFromNow } from "@/lib/time";
import { isRemoteAddress, resolveZone, zoneKey } from "@/lib/geo/zone";
import {
  DELIVERY_BLACKOUT_KEY,
  DELIVERY_BLACKOUT_LABEL,
  firstOpenDay,
  normalizeBlackout,
} from "@/lib/delivery-blackout";
import { khorooRequired } from "@/lib/geo/locations";
import {
  composeDetail,
  splitDetail,
} from "@/features/checkout/components/address-fields";
import {
  NEW_ADDRESS,
  SavedAddresses,
} from "@/features/checkout/components/saved-addresses";
import {
  AddressDialog,
  type AddressFormValue,
} from "@/features/checkout/components/address-dialog";
import { CheckoutSection } from "@/features/checkout/components/checkout-section";
import { CouponField } from "@/features/checkout/components/coupon-field";
import { OrderLines } from "@/features/checkout/components/order-lines";
import { GuestPerksPrompt } from "@/features/checkout/components/guest-perks-prompt";
import { LoyaltyField } from "@/features/checkout/components/loyalty-field";
import { useCoupon } from "@/features/checkout/use-coupon";
import {
  CHECKOUT_DRAFT_KEY,
  SAVED_CHECKOUTS_QUERY_KEY,
  clearResumedSaved,
  deleteSavedCheckout,
  postSavedCheckout,
  readResumedSaved,
} from "@/features/checkout/saved-checkouts";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { useQueryClient } from "@tanstack/react-query";
import {
  clearPendingOrder,
  fetchPendingStatus,
  markReturnPoint,
  readPendingOrder,
  readReturnPoint,
  savePendingOrder,
  toLineInput,
  type PendingOrder,
} from "@/features/checkout/pending-order";
import { formatNumber, formatPrice } from "@/lib/format";
import { toast } from "@/lib/toast";
import {
  DEFAULT_LOYALTY_RULES,
  parseLoyaltyRules,
  pointsEarnedFor,
} from "@/lib/loyalty";
import {
  useCart,
  selectCheckoutSubtotal,
  selectCheckoutGross,
} from "@/features/cart/store";
import {
  useCheckoutLines,
  getCheckoutLines,
} from "@/features/cart/use-cart-selection";
import { trackBeginCheckout } from "@/lib/analytics";
import { createClient } from "@/lib/supabase/browser";
import { getUserRetrying } from "@/lib/supabase/auth-errors";
import type { AddressRow } from "@/db/types";
import { useMyTier } from "@/features/tiers/use-tier";
import { pointsAtTierRate, tierByKey } from "@/features/tiers/lib";
import { orderSummaryRows } from "@/lib/orders/summary";
import { saleBreakdownOf } from "@/lib/orders/price-breakdown";

interface ShippingSettingsShape {
  zones: {
    code?: string;
    name: string;
    fee: number;
    deliverable?: boolean;
    remote?: boolean;
    areas?: string[];
  }[];
}

/**
 * Ready-made delivery notes. Хүргэлтэд үнэхээр өөр үйлдэл шаарддагийг л
 * үлдээв — «өөр хүн хүлээж авна» гэдэг нь хүлээн авагчийн мэдээллээр аль
 * хэдийн шийдэгддэг, «ажлын цагаар хүргэх» нь хүргэлтийн цагтай зөрчилддөг.
 * «Хүргэхээс өмнө залгах»-ыг клиентийн хүсэлтээр хассан (2026-11).
 */
const NOTE_OPTIONS = ["Бэлгийн боолт хийлгэх"];

/**
 * Тэмдэглэл / унаа явах газар — утсан дээр 2 мөр textarea (урт текст
 * харагдана), десктоп дээр `Input`-тэй ижил нэг мөрийн өндөр.
 */
const NoteInput = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, rows = 2, ...props }, ref) => {
  const field = useFieldProps(props);
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={cn(
        "bg-secondary placeholder:text-muted-foreground field-edge flex w-full resize-none rounded-md px-3 py-2 text-base placeholder:text-sm md:h-10 md:text-sm",
        className,
      )}
      {...field}
    />
  );
});
NoteInput.displayName = "NoteInput";

/** Бүртгэлийн утсыг (+976…, зай, зураастай) 8 оронтой болгоно; таарахгүй бол null. */
function localPhone(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/gu, "");
  const local =
    digits.length === 11 && digits.startsWith("976") ? digits.slice(3) : digits;
  return /^\d{8}$/u.test(local) ? local : null;
}

/**
 * «Хүргүүлэх өдөр»-ийн доорх хүргэлтийн нөхцөл (клиентийн текст, 2026-12).
 * Утсан дээр 4 мөр нь ~380px саарал текст болж боолт, тэмдэглэлийг эхний
 * дэлгэцээс түлхдэг байсан тул гол хоёрыг (маргааш хүргэх, лавлах утас)
 * харуулж, урьдчилсан / яаралтай хүргэлтийг «Дэлгэрэнгүй»-д нуув.
 */
function DeliveryNotes({ phone }: { phone: string }) {
  return (
    <div className="text-muted-foreground space-y-1 pt-0.5 text-xs/relaxed">
      <p>
        Хамгийн эртдээ захиалга хийсэн өдрийн маргааш нь өдөртөө багтаж
        хүргэгдэнэ. Лавлах утас:{" "}
        <a
          href={`tel:${phone}`}
          className="text-foreground font-medium underline-offset-2 hover:underline"
        >
          {phone}
        </a>{" "}
        <span className="whitespace-nowrap">({SUPPORT_HOURS})</span>
      </p>
      <details className="group">
        <summary className="text-foreground inline-flex min-h-8 cursor-pointer list-none items-center gap-1 font-medium [&::-webkit-details-marker]:hidden">
          Урьдчилсан болон яаралтай хүргэлт
          <ChevronDown
            className="size-3.5 transition-transform group-open:rotate-180"
            aria-hidden
          />
        </summary>
        <ul className="marker:text-muted-foreground list-disc space-y-1 pl-4">
          <li>
            {MAX_PREORDER_DAYS} хоногийн доторх хүссэн өдрөө сонгон урьдчилан
            захиалах боломжтой бөгөөд сонгосон өдөр тань хүргэгдэнэ.
          </li>
          <li>
            Яаралтай хүргүүлэх бол утсаар эсвэл чатаар холбогдож, шуурхай
            хүргэлтийн боломжийг урьдчилан лавласны дараа захиалгаа өгнө үү.{" "}
            <strong className="text-foreground font-medium">
              (Нэмэлт төлбөртэй)
            </strong>
          </li>
        </ul>
      </details>
    </div>
  );
}

/** Заавал биш талбарын шошго — «(заавал биш)» нь бүдэг, мөр таслахгүй. */
function OptionalLabel({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}{" "}
      <span className="text-muted-foreground font-normal">(заавал биш)</span>
    </>
  );
}

/** Утсан дээр 44px (WCAG 2.5.8), десктоп дээр UI-ийн 40px хэвээр. */
const TOUCH_FIELD = "h-11 md:h-10";

const formSchema = checkoutSchema
  .omit({
    items: true,
    collections: true,
    extras: true,
    expected: true,
  })
  .extend({
    // Өдөр урьдчилан сонгогддоггүй (клиент, 2026-12) — формын шалгалтад
    // заавал, ингэснээр бусад талбарын алдаатай НЭГ ДОР гарна. Серверийн
    // схемд optional хэвээр (хуучин клиент, зочны бусад урсгал).
    deliverOn: z
      .string({ required_error: "Хүргүүлэх өдрөө сонгоно уу." })
      .regex(/^\d{4}-\d{2}-\d{2}$/u, "Хүргүүлэх өдрөө сонгоно уу."),
  });
type FormValues = z.infer<typeof formSchema>;

/**
 * Бүртгүүлэх / нэвтрэх / «Миний купон» руу явахад бөглөсөн зүйл нь алга
 * болохгүй байх түлхүүр.
 *
 * Энэ хуудсын төлөв бүхэлдээ React state — «Бүртгүүлэх» дарахад хүлээн авагч,
 * утас, хаягийн ноорог, хүргэх өдөр, тэмдэглэл, бэлгийн сонголт бүгд устдаг
 * байв. `?next=/checkout`-оор буцаж ирэхэд тэднийг эргүүлж тавина.
 */
const DRAFT_KEY = CHECKOUT_DRAFT_KEY;

interface CheckoutDraft {
  values: Partial<FormValues>;
  khoroo: number | null;
  address: AddressFormValue | null;
  noteTags: string[];
  giftIds: string[];
  /**
   * Сонгосон хадгалсан хаягийн id (эсвэл NEW_ADDRESS). Үгүй бол нэвтрэлт
   * ачаалагдахад үндсэн хаяг сонгогдож, сэргээсэн хаягийг дарж бичнэ.
   */
  addressChoice?: string;
  /** Оноогоор төлөх дүн — хуучин ноорогт байхгүй байж болно. */
  loyaltyWanted?: number;
}

/** Бөглөсөн хэсгийг хадгална — `?next=`-ээр буцаж ирэхэд л уншигдана. */
function saveDraft(draft: CheckoutDraft) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Private mode / хориглосон storage — ноорог алга болно, урсгал таслахгүй.
  }
}

/** Ноорогийг нэг л удаа уншина: буцаад авсны дараа шууд устгана. */
function takeDraft(): CheckoutDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(DRAFT_KEY);
    return JSON.parse(raw) as CheckoutDraft;
  } catch {
    return null;
  }
}

/**
 * `?next=` нь баталгаажуулалтын формд аль хэдийн байдаг (phone-auth-form) —
 * checkout нь түүнийг ашигладаггүй байсан тул бүртгүүлэх рүү явсан хүн
 * буцаж ирэх замгүй /-д хаягддаг байв.
 */
const REGISTER_HREF = "/register?next=%2Fcheckout";
/** Купон, V point зөвхөн бүртгэлтэй хэрэглэгчид (0104) — нэвтрээд буцна. */
const LOGIN_HREF = "/login?next=%2Fcheckout";

/**
 * Алдаатай талбар аль хэсэгт байгаа вэ. Утсан дээр товч нь 4 дэлгэцийн доор
 * байдаг тул «дарсан ч юу ч болохгүй» гэсэн мэдрэмжийг зөвхөн энэ зураглал
 * дээр суурилсан гүйлгэлт л арилгана (`CheckoutSection` дээрх `scroll-mt-24`).
 */
/**
 * Модал хаагдаж, Radix фокусаа нээсэн товч руу буцаах хүртэлх зай.
 *
 * `ResponsiveDialog` нь `onCloseAutoFocus`-ыг гадагш гаргадаггүй (`components/ui`
 * — шууд засахгүй), тиймээс фокусыг нь булаалгүй авахын тулд хаалт дуустал
 * хүлээнэ. Гүйлгэлт нь `smooth` тул энэ зай нүдэнд мэдэгдэхгүй.
 */
const DIALOG_CLOSE_MS = 150;

/** Хаягийн цонхоор бөглөгддөг талбарууд — хаяг тавигдахад алдаа нь арилна. */
const ADDRESS_FIELDS = [
  "shipCity",
  "shipDistrict",
  "shipDetail",
  "shipZone",
] as const;

const SECTION_ORDER = ["checkout-address", "checkout-recipient"] as const;

const ERROR_SECTION: Record<string, string> = {
  shipCity: "checkout-address",
  shipDistrict: "checkout-address",
  shipDetail: "checkout-address",
  shipZone: "checkout-address",
  deliverOn: "checkout-address",
  note: "checkout-address",
  contactName: "checkout-recipient",
  contactPhone: "checkout-recipient",
  contactEmail: "checkout-recipient",
};

export default function CheckoutPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Захиалга сагснаас *сонгосон* мөрүүдийг л авна — сонгоогүй бараа сагсандаа
  // үлдэж, дараа нь тусад нь захиалагдана.
  const { items, collections, extras, buyNow } = useCheckoutLines();
  const cartLineCount = useCart(
    (s) => s.items.length + s.collections.length + s.extras.length,
  );
  const subtotal = useCart(selectCheckoutSubtotal);
  /**
   * Хямдралын өмнөх барааны дүн. Багцын мөр нь хямдруулсан үнээрээ бичигдэж
   * байсан тул хэмнэлт хаана ч харагдахгүй — тоймын мөр бүр үндсэн үнээ
   * хэлж, хэмнэлт нь доороо тусдаа мөр болж байж л «яагаад ийм дүн гарав»
   * гэдгийг дээрээс доош уншиж болно.
   */
  const grossSubtotal = useCart(selectCheckoutGross);
  const coupon = useCart((s) => s.coupon);
  const setCartCoupon = useCart((s) => s.setCoupon);
  const removeOrdered = useCart((s) => s.clearOrdered);
  const [confirm, confirmDialog] = useConfirm();
  const removeLine = useCart((s) => s.remove);
  const setQty = useCart((s) => s.setQty);
  const [mounted, setMounted] = React.useState(false);
  /**
   * Энэ хуудсанд байхад захиалж болохгүй болж, тоймоос хасагдсан мөрүүд.
   * Сагсны мөр бүр дор шалтгаанаа бичдэг ч тойм мөрийг шууд алга болгодог —
   * ганц мөр байсан бол «Бараа сонгогдоогүй» гэсэн шалтгаангүй хоосон дэлгэц
   * гарч, хэрэглэгч юу болсныг ойлгодоггүй байв.
   */
  const [unavailable, setUnavailable] = React.useState<string[]>([]);
  const addUnavailable = React.useCallback(
    (labels: string[]) =>
      setUnavailable((prev) => [...new Set([...prev, ...labels])]),
    [],
  );
  /**
   * Төлбөрийн хуудаснаас буцаж ирсэн бол хүлээгдэж буй захиалгын хуулбар
   * (`pending-order.ts`). Төлөвийг нь асууж байх зуур хоосон сагсны төлөв
   * анивчихгүйн тулд `restoring`.
   */
  const pendingRef = React.useRef<PendingOrder<CheckoutDraft> | null>(null);
  const [pendingOrderNo, setPendingOrderNo] = React.useState<string | null>(
    null,
  );
  const [restoring, setRestoring] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  // Захиалга үүсээд төлбөрийн хуудас руу шилжих хооронд сагс хоосорсон тул
  // «Сагс хоосон байна» гэсэн хоосон төлөв анивчдаг байсан — router.push нь
  // тэр хооронд хийгддэг. Шилжиж байгаа гэдгээ тусад нь тэмдэглэнэ.
  const [leaving, setLeaving] = React.useState(false);
  /** «Дараа авахаар хадгалах» хүсэлт явж байгаа эсэх. */
  const [savingForLater, setSavingForLater] = React.useState(false);
  /** Шилжих үеийн мессеж — төлбөр рүү эсвэл хадгалаад «Миний захиалга» руу. */
  const [leavingLabel, setLeavingLabel] = React.useState(
    "Төлбөрийн хуудас руу шилжиж байна…",
  );
  const [serverError, setServerError] = React.useState<string | null>(null);
  // Хэрэглэсэн барааны зөвшөөрөл (§18.5): сагсны мөр хэлнэ; хуучин сагсанд
  // тэмдэггүй бол сервер `USED_GOODS_CONSENT_REQUIRED`-ээр хэлнэ.
  const [usedConsent, setUsedConsent] = React.useState(false);
  const [consentAsked, setConsentAsked] = React.useState(false);
  const [consentError, setConsentError] = React.useState(false);
  /**
   * Серверийн алдааны блок руу заасан ref.
   *
   * Утсан дээр «Төлбөр төлөх» нь доод ирмэгт наалдсан зурвас, харин энэ мессеж
   * нь тоймын картын дотор — ө.х. дарсан товч ба гарсан хариу хоёр өөр
   * дэлгэцэн дээр байдаг. Алдаа гарахад юу ч хөдлөхгүй тул хэрэглэгч товчийг
   * ажиллахгүй байна гэж үзэж дахин дардаг. Талбарын алдааг (`onInvalid`)
   * аль хэдийн гүйлгэдэг шигээ үүнийг ч гүйлгэнэ.
   */
  const serverErrorRef = React.useRef<HTMLParagraphElement>(null);
  /**
   * Серверийн дахин бодсон дүн (0149, §6.2 №5). Захиалгын дүн хэрэглэгчийн
   * харснаас өөр гарвал сервер захиалга үүсгэлгүй шинэ дүнг буцаана — тэр
   * дүнг тоймд харуулаад, ИЖИЛ захиалгыг дахин дарахад (`key` = хүсэлтийн
   * хээ) яг тэр дүнг «баталсан дүн» болгож илгээнэ. Сагс, хаяг, купон,
   * оноо өөрчлөгдвөл хүчингүй.
   */
  const [serverQuote, setServerQuote] = React.useState<{
    key: string;
    totals: ServerTotals;
  } | null>(null);
  /**
   * Нэмэлт барааны тоо хүрэлцэхгүй / шил зарагдсан — мөр бүрийн сонголттой
   * (plan §10): тоог автоматаар багасгахгүй, хэрэглэгч шийднэ.
   */
  const [extraIssue, setExtraIssue] = React.useState<{
    key: string;
    name: string;
    available: number;
    sold: boolean;
  } | null>(null);

  const [authed, setAuthed] = React.useState(false);
  /**
   * Нэвтрэлтийг шалгаж дууссан эсэх. `authed` нь хариу иртэл false байдаг тул
   * үүнгүйгээр нэвтэрсэн хэрэглэгчид «нэвтэрнэ үү» мөр нэг хором анивчина.
   */
  const [authChecked, setAuthChecked] = React.useState(false);
  const [addresses, setAddresses] = React.useState<AddressRow[]>([]);
  /** Chosen saved address id, or NEW_ADDRESS for the one typed in the dialog. */
  const [addressChoice, setAddressChoice] = React.useState(NEW_ADDRESS);
  /** Popup-аар оруулсан шинэ хаяг — хадгалсан хаягтай ижил карт болж харагдана. */
  const [draft, setDraft] = React.useState<AddressFormValue | null>(null);
  const [addressOpen, setAddressOpen] = React.useState(false);
  /**
   * Popup-ыг ямар утгаар нээх вэ. Ихэвчлэн `draft` (сүүлд бичсэн хаяг), харин
   * хадгалсан хаягийн дутуу хороог гүйцээх үед тэр хаягийн утгаар нээнэ.
   */
  const [addressSeed, setAddressSeed] = React.useState<AddressFormValue | null>(
    null,
  );

  const [loyaltyPoints, setLoyaltyPoints] = React.useState(0);
  const [loyaltyRules, setLoyaltyRules] = React.useState(DEFAULT_LOYALTY_RULES);
  // Туг асаалттай бол оноо түвшний хувиар (0143); зочинд `undefined`.
  const { data: myTier } = useMyTier();
  /**
   * Оноогоор төлөхөөр хэрэглэгчийн ӨӨРӨӨ бичсэн дүн (₮). Өмнө нь энэ нь
   * чагт байсан тул «бүгд эсвэл юу ч үгүй» гэсэн хоёрхон сонголттой байв.
   */
  const [loyaltyWanted, setLoyaltyWanted] = React.useState(0);
  // Zones come from admin settings (A10); the constants are only a fallback
  // for demo mode / while the settings row loads.
  const [zones, setZones] = React.useState<ShippingZoneConfig[]>([
    ...SHIPPING_ZONES,
  ]);
  /** Дэлгүүрийн утас — хүргэлтгүй бүсэд гарах бодит гарц (админы тохиргоо). */
  const [storePhone, setStorePhone] = React.useState<string | null>(null);
  const [noteTags, setNoteTags] = React.useState<string[]>([]);
  const [giftIds, setGiftIds] = React.useState<string[]>([]);
  // Азын хүрдний бодит шагнал (0165/0170): энэ захиалгад хавсаргах эргэлтүүд.
  const wheelOn = useFeatureFlag("lucky_wheel");
  // Нэмэлт бараа нээлттэй бол үнэгүй «Бэлгийн боолт» chip-ийн оронд
  // төлбөртэй «Бэлгийн боодол» (CheckoutGiftWrap) — хоёр газар асуухгүй.
  const extrasOn = useFeatureFlag("extras_shop");
  // Боодлын бараа бодитоор санал болгогдож байгаа эсэх — байхгүй бол хуучин
  // chip буцаж гарна (CheckoutGiftWrap `fallback`).
  const [giftWrapOffered, setGiftWrapOffered] = React.useState(false);
  // Бэлгийн боолтын сонголт (0226, туг `packaging_options`) — бараа биш,
  // нэмэлт барааны «Бэлгийн боодол»-ын оронд. Үнэ нь дүн дээр нэмэгдэнэ.
  const packagingOn = useFeatureFlag("packaging_options");
  const [packaging, setPackaging] = React.useState<SelectedPackaging | null>(
    null,
  );
  const [packagingReload, setPackagingReload] = React.useState(0);
  // Сагсаар ч, «Захиалах»-аар ч нэг дүрэм — зөвхөн дагалдах хэрэгсэл, хоосон
  // шилтэй захиалгад боох зүйл байхгүй (`canWrapOrder`).
  const packagingOffered =
    packagingOn && canWrapOrder({ items, collections, extras });
  const packagingFee = packagingOffered ? (packaging?.price ?? 0) : 0;
  const [prizeSpinIds, setPrizeSpinIds] = React.useState<string[]>([]);
  // Khoroo lives outside the form: it is folded into shipDetail on submit,
  // since orders has no dedicated column for it.
  const [khoroo, setKhoroo] = React.useState<number | null>(null);
  // A ref, not state: we re-submit from the modal's click handler and the flag
  // has to be visible to onSubmit in that same tick.
  const guestWarned = React.useRef(false);
  const [showGuestWarning, setShowGuestWarning] = React.useState(false);
  // Бэлгийн эрхээ ашиглаагүйг нэг л удаа асууна: үнэгүй дээжийн төлөө
  // худалдан авалтыг хаах нь буруу, харин дуугүй өнгөрөөх нь ч буруу.
  const giftWarned = React.useRef(false);
  /**
   * Идемпотентын түлхүүр (`order_requests`, 0087). Хүсэлт илгээх мөчид
   * үүсэж, захиалга амжилттай үүсмэгц цэвэрлэгдэнэ — өөрөөр хэлбэл «дахин
   * оролдох» бүр ижил түлхүүрийг, харин ШИНЭ захиалга шинэ түлхүүрийг авна.
   */
  const requestIdRef = React.useRef<string | null>(null);
  const [showGiftWarning, setShowGiftWarning] = React.useState(false);
  // Купон бодох мөрүүд (0238) — сервер дүнг эдгээрээр өөрөө бодно.
  const couponCart = React.useMemo(
    () => ({ items, collections, extras }),
    [items, collections, extras],
  );
  // Купоны бүх логик (санал болгох, дахин шалгах) нэг hook дотор.
  const {
    discount,
    eligibleSubtotal: couponEligibleSubtotal,
    offers,
    autoApplied: couponAutoApplied,
    code,
    setCode,
    apply: applyCoupon,
    applying,
    offersLoading,
    noEligibleLines: couponHidden,
    message: couponMsg,
    pick: pickCoupon,
    clear: clearCoupon,
  } = useCoupon(subtotal, { enabled: mounted && authed, cart: couponCart });

  // Гарсан хэрэглэгчийн сагсанд үлдсэн купон зочинд хамаарахгүй — сервер ч
  // татгалзана (0104), тиймээс харуулж хуурахгүй.
  React.useEffect(() => {
    if (authChecked && !authed && coupon) setCartCoupon(null);
  }, [authChecked, authed, coupon, setCartCoupon]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    setError,
    clearErrors,
    setFocus,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    // Өөрсдөө фокуслана: RHF-ийн автомат фокус нь бүртгэгдсэн ЭХНИЙ талбар руу
    // (Нэр) үсэрч, хаягийн алдааг давж гардаг — хаягийн талбарууд popup дотор
    // байдаг тул RHF тэднийг «байхгүй» гэж үзнэ.
    shouldFocusError: false,
    defaultValues: {
      shipCity: "",
      shipZone: SHIPPING_ZONES[0].code,
      paymentMethod: "qpay",
    },
  });

  /**
   * Форм буруу бол эхний алдаатай хэсэг рүү гүйлгэнэ.
   *
   * react-hook-form-ийн өөрийнх нь `shouldFocusError` энд ажиллахгүй: хаягийн
   * талбарууд `register`-дээгүй (popup дотор амьдардаг, `setValue`-ээр
   * бичигддэг) тул фокуслах ref байхгүй. Утсан дээр товч нь хуудасны ёроолд
   * байдаг учир ямар нэг харагдах хариу үйлдэлгүй бол дарсан хүн энэ товчийг
   * эвдэрсэн гэж үзнэ.
   */
  const onInvalid = React.useCallback((formErrors: Record<string, unknown>) => {
    // Хамгийн ДЭЭД талын алдаатай хэсэг рүү, resolver-ийн түлхүүрийн
    // дарааллаар биш: хэрэглэгч хуудсыг дээрээс доош уншдаг, схемийн
    // дарааллаар биш.
    const ids = new Set(
      Object.keys(formErrors)
        .map((key) => ERROR_SECTION[key])
        .filter(Boolean),
    );
    const target = SECTION_ORDER.find((id) => ids.has(id));
    if (!target) return;
    const section = document.getElementById(target);
    section?.scrollIntoView({ behavior: "smooth", block: "start" });
    // Хэсэг дотроо бичих талбартай бол түүнийг фокуслана (гар утсан дээр
    // гар нь дараагийн алхмыг өөрөө хэлнэ). `preventScroll` — эс тэгвээс
    // браузар дөнгөж эхэлсэн гүйлгэлтийг таслана.
    //
    // Хаяг огт оруулаагүй үед хэсэгт `aria-invalid` талбар байхгүй (талбарууд
    // popup дотор) тул фокус товч дээрээ үлдэж, гарын хэрэглэгч, дэлгэц
    // уншигч хаашаа явахаа мэддэггүй байв — хэсгийн эхний үйлдэл рүү
    // (сонгосон хаяг / «Шинэ хаяг нэмэх») шилжүүлнэ.
    const focusTarget =
      section?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
      section?.querySelector<HTMLElement>(
        '[role="radio"][aria-checked="true"], button, input',
      );
    focusTarget?.focus({ preventScroll: true });
  }, []);

  /**
   * Бэлгийн хэсэг рүү аваачна — гүйлгэхээс гадна ФОКУС ч зөөнө.
   *
   * Зөвхөн `scrollIntoView` хийвэл гарын товчлуур, дэлгэц уншигчаар ажиллаж
   * буй хүн байрандаа үлддэг: харагдах цонх нүүсэн ч табын байрлал хөдөлдөггүй.
   * Модалаас дуудагдахад бүр дор: дарсан товч нь модалтайгаа хамт алга болдог
   * тул фокус `<body>` дээр унана. Хэсэг өөрөө `tabIndex={-1}` авч фокусыг
   * хүлээж авна.
   */
  const goToGifts = React.useCallback(() => {
    const el = document.getElementById("checkout-gift");
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    el.focus({ preventScroll: true });
  }, []);

  // Алдаа гарах бүрд түүн рүү гүйлгэнэ. `serverError`-ийг өөрчлөх бүр цэвэрлээд
  // дахин тавьдаг тул ижил мессеж дахин гарсан ч энэ ажиллана.
  React.useEffect(() => {
    if (!serverError) return;
    serverErrorRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }, [serverError]);

  /** Наалдсан төлбөрийн зурвас гарах эсэх — хоосон / шилжих төлөвт гарахгүй. */
  const showPayBar =
    mounted &&
    !leaving &&
    (items.length > 0 || collections.length > 0 || extras.length > 0);
  // Зурвас доод цэсний ОРОНД суудаг — хоёулаа зэрэг хөвж, дэлгэцийн 17%-ийг
  // эзлэхээс сэргийлнэ. Зурвас байхгүй үед цэс эргэж гарна.
  useClaimBottomBar(showPayBar);

  /** Бүртгэл, купоны хуудас руу явахын өмнө бөглөсөн бүхнээ хадгална. */
  const keepDraft = React.useCallback(() => {
    saveDraft({
      values: getValues(),
      khoroo,
      address: draft,
      noteTags,
      giftIds,
      addressChoice,
      loyaltyWanted,
    });
  }, [
    getValues,
    khoroo,
    draft,
    noteTags,
    giftIds,
    addressChoice,
    loyaltyWanted,
  ]);

  /**
   * Хаягаас автоматаар бөглөсөн сүүлийн нэр, утас. Талбарын одоогийн утга
   * үүнтэй ижил бол «хүн гараар бичээгүй» гэж үзэж, дараагийн хаягаар солино.
   */
  const autoContact = React.useRef<
    Partial<Record<"contactName" | "contactPhone", string>>
  >({});
  /**
   * Хүлээн авагчийг нэг мөрөөс задалж бүтэн талбараар засаж байгаа эсэх.
   * Хаяг солигдоход хаагдана — шинэ хаягийн хүн дахин нэг мөр болно.
   */
  const [recipientEditing, setRecipientEditing] = React.useState(false);

  /**
   * Fills the form from a saved address, recipient name and phone included.
   *
   * Нэр, утсыг зөвхөн ХООСОН эсвэл өмнөх хаягаас бөглөгдсөн хэвээрээ байвал
   * солино. Өмнө нь хэрэглэгч хаяг сонгох бүрд дарагддаг байсан тул «бэлэг —
   * өөр хүн хүлээж авна» гээд бичсэн нэр нь хаяг солиход алга болдог байв.
   * Буцаж ирсэн draft-ын утга ч мөн адил хадгалагдана.
   */
  const fillContact = React.useCallback(
    (key: "contactName" | "contactPhone", v: string | null | undefined) => {
      if (!v) return;
      const current = getValues(key) ?? "";
      if (current && current !== autoContact.current[key]) return;
      // Өмнөх алдаа (жишээ нь хоосон утас) шинэ утгаар шууд арилна, харин
      // хадгалсан хаягийн буруу утас (жишээ нь «123») тэр дороо алдаа болж
      // гарна — илгээсний дараа биш.
      setValue(key, v, { shouldValidate: true });
      autoContact.current[key] = v;
    },
    [getValues, setValue],
  );

  const applyAddress = React.useCallback(
    (a: AddressRow) => {
      clearErrors(ADDRESS_FIELDS);
      fillContact("contactName", a.recipient);
      fillContact("contactPhone", a.phone);
      setValue("shipCity", a.city);
      setValue("shipDistrict", a.district ?? "");
      // Хадгалсан хаяг нь хороогоо чөлөөт текстийн эхэнд авч явдаг
      // (`composeDetail`). Өмнө нь энд `setKhoroo(null)` гэж бичээд
      // «detail аль хэдийн агуулж байгаа» гэж тайлбарласан байв — харагдацын
      // хувьд үнэн ч, ХҮРГЭЛТИЙН БҮС нь `shipKhoroo`-гоос бодогддог тул
      // хадгалсан хаягаар захиалсан хүн хороо-тусгай бүсийн үнийг хэзээ ч
      // авдаггүй, шинээр бичсэн хүн авдаг байв — нэг хаяг, хоёр өөр үнэ.
      // Одоо хадгалсан мөрийг `address-book` шиг задалж, хоёуланг нь сэргээнэ
      // (`composeDetail` дахин үүсгэх тул давхар угтвар үүсэхгүй).
      const parts = splitDetail(a.detail);
      setValue("shipDetail", parts.detail);
      setKhoroo(parts.khoroo);
    },
    [setValue, fillContact, clearErrors],
  );

  // Бүртгүүлэх/нэвтрэх рүү явчихаад буцаж ирсэн бол бөглөсөн зүйлээ эргүүлж
  // авна. Нэг л удаа уншигдана (`takeDraft` уншаад устгана) тул дараагийн
  // цэвэр захиалга хуучин хүний нэрээр эхлэхгүй.
  /**
   * Ноорогоос шинэ хаяг сэргээсэн эсэх. Нэвтрэлт ачаалагдсаны дараа үндсэн
   * хадгалсан хаягийг автоматаар сонгох нь түүнийг (ба «Энэ хаягийг хадгалах»
   * сонголтыг) дарж бичдэг байв — ref учир async хариунд ч харагдана.
   */
  const restoredNewAddress = React.useRef(false);

  const restoreDraft = React.useCallback(
    (saved: CheckoutDraft) => {
      for (const [key, value] of Object.entries(saved.values)) {
        if (value != null && value !== "") {
          setValue(key as keyof FormValues, value as never);
        }
      }
      setKhoroo(saved.khoroo);
      // Хассан сонголт хуучин draft-аас сэргэвэл товчгүй тул харагдахгүй ч
      // захиалгын тэмдэглэлд орчихно — зөвхөн одоо байгааг нь авна.
      setNoteTags(saved.noteTags.filter((t) => NOTE_OPTIONS.includes(t)));
      setGiftIds(saved.giftIds);
      if (saved.address) {
        setDraft(saved.address);
        setAddressChoice(NEW_ADDRESS);
        restoredNewAddress.current = true;
      } else if (saved.addressChoice && saved.addressChoice !== NEW_ADDRESS) {
        // Хадгалсан хаяг — талбарууд нь дээр сэргэсэн, сонголтыг л тавина.
        setAddressChoice(saved.addressChoice);
        restoredNewAddress.current = true;
      }
      if (saved.loyaltyWanted) setLoyaltyWanted(saved.loyaltyWanted);
    },
    [setValue],
  );

  React.useEffect(() => {
    const saved = takeDraft();
    if (saved) {
      restoreDraft(saved);
      return;
    }
    // Төлбөрийн хуудаснаас буцаж ирсэн (эсвэл төлөөгүй орхисон) захиалга.
    // Зөвхөн «Буцах»-аар ирсэн бол — шинээр ирсэн хүний сонголтыг дарахгүй.
    const pending = readPendingOrder<CheckoutDraft>();
    if (!pending || pending.payToken !== readReturnPoint()) return;
    let alive = true;
    setRestoring(true);
    fetchPendingStatus(pending.payToken).then((status) => {
      if (!alive) return;
      setRestoring(false);
      // Төлөгдсөн захиалгын мөрийг сагсанд буцааж хийхгүй.
      if (status === "paid") {
        clearPendingOrder();
        return;
      }
      const cart = useCart.getState();
      if (pending.buyNow) {
        // «Захиалах» мөр сагсанд ороогүй — сагсны агуулгаас үл хамааран
        // тэр мөрийг л сэргээнэ.
        const [item] = pending.items;
        const [bundle] = pending.collections;
        const [extra] = pending.extras ?? [];
        if (!cart.buyNow && item)
          cart.startBuyNow(
            ...toLineInput(item),
            (pending.extras ?? []).map((e) => toLineInput(e)[0]),
          );
        else if (!cart.buyNow && bundle)
          cart.startBuyNowCollection(...toLineInput(bundle));
        else if (!cart.buyNow && extra)
          cart.startBuyNowExtra(...toLineInput(extra));
      } else {
        const lines = getCheckoutLines();
        if (
          lines.items.length === 0 &&
          lines.collections.length === 0 &&
          lines.extras.length === 0
        ) {
          for (const item of pending.items) cart.add(...toLineInput(item));
          for (const bundle of pending.collections)
            cart.addCollection(...toLineInput(bundle));
          for (const extra of pending.extras ?? [])
            cart.addExtra(...toLineInput(extra));
        }
      }
      if (pending.coupon) cart.setCoupon(pending.coupon);
      restoreDraft(pending.draft);
      if (status === "cancelled") {
        // Захиалга нь хүчингүй — мэдээлэл нь сэргэсэн, дахин дарахад
        // шинэ захиалга үүснэ.
        clearPendingOrder();
        return;
      }
      pendingRef.current = pending;
      setPendingOrderNo(pending.orderNo);
    });
    return () => {
      alive = false;
    };
  }, [restoreDraft]);

  // Сонгож болох хүргэлтийн өдрүүд. Mount-ийн дараа бодогдоно: сервер ба
  // браузарын өдөр зөрвөл (шөнө дунд, өөр цагийн бүс) hydration зөрчилдөнө.
  const [deliveryDays, setDeliveryDays] = React.useState<string[]>([]);
  React.useEffect(() => {
    const days = Array.from({ length: MAX_PREORDER_DAYS }, (_, i) =>
      ubDayFromNow(i + 1),
    );
    // Өдрийг урьдчилан сонгохгүй (клиент, 2026-12): хэрэглэгч өөрөө сонгоно,
    // эс тэгвээс «маргааш» гэдгийг анзааралгүй өнгөрөөдөг.
    setDeliveryDays(days);
  }, []);

  // Админы хаасан өдрүүд («Дотоод ажилтай») — сонгох боломжгүй, харин
  // жагсаалтад үлдэнэ: өдөр алга болбол хэрэглэгч яагаад гэдгийг мэдэхгүй.
  const [blockedDays, setBlockedDays] = React.useState<ReadonlySet<string>>(
    () => new Set(),
  );
  React.useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let alive = true;
    supabase
      .from("settings")
      .select("value")
      .eq("key", DELIVERY_BLACKOUT_KEY)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive) return;
        setBlockedDays(
          new Set(
            normalizeBlackout((data as { value?: unknown } | null)?.value),
          ),
        );
      });
    return () => {
      alive = false;
    };
  }, []);
  const openDay = firstOpenDay(deliveryDays, blockedDays);
  const allDaysBlocked = deliveryDays.length > 0 && openDay === null;
  const chosenDay = watch("deliverOn");
  // Сонгосон (эсвэл ноорогоос сэргэсэн) өдөр хаагдсан эсвэл жагсаалтаас
  // гарсан (хуучин ноорог) бол сонголтыг арилгана — хэрэглэгч дахин сонгоно.
  React.useEffect(() => {
    if (!chosenDay || deliveryDays.length === 0) return;
    if (blockedDays.has(chosenDay) || !deliveryDays.includes(chosenDay))
      setValue("deliverOn", "");
  }, [chosenDay, blockedDays, deliveryDays, setValue]);

  // Delivery zones + free-shipping threshold are admin-configurable (A10).
  React.useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    (async () => {
      const [{ data }, { data: storeRow }] = await Promise.all([
        supabase
          .from("settings")
          .select("value")
          .eq("key", "shipping")
          .maybeSingle(),
        supabase
          .from("settings")
          .select("value")
          .eq("key", "store")
          .maybeSingle(),
      ]);
      const phone = (storeRow as { value?: { phone?: string } } | null)?.value
        ?.phone;
      if (phone) setStorePhone(phone);
      const v = (data as { value?: Partial<ShippingSettingsShape> } | null)
        ?.value;
      if (!v) return;
      if (Array.isArray(v.zones) && v.zones.length) {
        const loaded = v.zones.map((z) => ({
          code: z.code?.trim() || z.name,
          name: z.name,
          fee: Number(z.fee) || 0,
          // rows saved before this field existed are deliverable by default
          deliverable: z.deliverable !== false,
          remote: z.remote === true,
          areas: Array.isArray(z.areas) ? z.areas : [],
        }));
        setZones(loaded);
        const first = loaded.find((z) => z.deliverable) ?? loaded[0];
        if (first) setValue("shipZone", zoneKey(first));
      }
    })();
  }, [setValue]);

  // begin_checkout fires once per visit to this page (todo №25).
  const checkoutTracked = React.useRef(false);
  React.useEffect(() => {
    if (checkoutTracked.current || !mounted) return;
    const { items: cartItems, collections: cartCols } = getCheckoutLines();
    if (cartItems.length === 0 && cartCols.length === 0) return;
    checkoutTracked.current = true;
    trackBeginCheckout(
      [
        ...cartItems.map((i) => ({
          id: i.productId,
          name: `${i.name} ${i.ml}ml`,
          brand: i.brand,
          price: i.unitPrice,
          quantity: i.qty,
        })),
        ...cartCols.map((c) => ({
          id: c.collectionId ?? c.slug,
          name: c.name,
          price: c.unitPrice,
          quantity: c.qty,
        })),
      ],
      selectCheckoutSubtotal(useCart.getState()),
    );
  }, [mounted]);

  React.useEffect(() => {
    setMounted(true);
    const supabase = createClient();
    if (!supabase) {
      setAuthChecked(true);
      return;
    }
    (async () => {
      // Түр алдаа (4G тасрах, auth 5xx) дээр дахин оролдоно — нэг удаагийн
      // `user: null`-ээс болж нэвтэрсэн хэрэглэгч «зочин» болж, купон, V point
      // нь алга болдог байв. Бүх оролдлого түр алдаагаар дуусвал (`undefined`)
      // зочин гэж үзнэ: захиалгын API нэвтрэлтийг cookie-оос өөрөө дахин шалгадаг.
      const user = await getUserRetrying(supabase);
      setAuthChecked(true);
      if (!user) return;
      setAuthed(true);
      const [
        { data: profile },
        { data: addrs },
        { data: setting },
        registeredEmail,
      ] = await Promise.all([
        supabase
          .from("profiles")
          .select("loyalty_points, full_name, phone")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("addresses")
          .select("*")
          .eq("user_id", user.id)
          .order("is_default", { ascending: false }),
        supabase
          .from("settings")
          .select("value")
          .eq("key", "loyalty")
          .maybeSingle(),
        // Бүртгэлтэй имэйл (/account → Имэйл мэдэгдэл). Олдохгүй бол зүгээр
        // л хоосон үлдэнэ — талбар нь заавал биш.
        fetch("/api/newsletter/me")
          .then((r) => (r.ok ? r.json() : null))
          .then((d: { email?: string | null } | null) => d?.email ?? null)
          .catch(() => null),
      ]);
      if (registeredEmail && !getValues("contactEmail")) {
        setValue("contactEmail", registeredEmail);
      }
      const p = profile as {
        loyalty_points?: number;
        full_name?: string | null;
        phone?: string | null;
      } | null;
      setLoyaltyPoints(p?.loyalty_points ?? 0);
      const rows = (addrs as AddressRow[] | null) ?? [];
      setAddresses(rows);
      // The query orders `is_default` first, so the head of the list is the
      // address to start on — a returning customer should not have to choose
      // the same one every time.
      if (rows[0] && !restoredNewAddress.current) {
        setAddressChoice(rows[0].id);
        applyAddress(rows[0]);
      } else {
        // Хадгалсан хаяггүй (эсвэл ноорогоос шинэ хаяг сэргэсэн) бол
        // хүлээн авагчийг бүртгэлийн нэр, утсаар бөглөнө — хоосон эсвэл
        // автоматаар бөглөгдсөн талбарыг л (гараар бичсэнийг дарахгүй).
        fillContact("contactName", p?.full_name?.trim());
        fillContact("contactPhone", localPhone(p?.phone));
      }
      setLoyaltyRules(
        parseLoyaltyRules((setting as { value?: unknown } | null)?.value),
      );
    })();
  }, [setValue, getValues, applyAddress, fillContact]);

  const keepDraftRef = React.useRef(keepDraft);
  keepDraftRef.current = keepDraft;
  const authedRef = React.useRef(authed);
  authedRef.current = authed;

  // Энэ хуудсан дээр байх үед session алдагдвал (токен сэргээлт 429 г.м.)
  // чимээгүй «зочин» болгохгүй, дахин нэвтрэхийг санал болгоно. Хэрэглэгч
  // өөрөө гарах нь формын POST-оор бүтэн шилжилт тул энд SIGNED_OUT ирэхгүй.
  React.useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_OUT" || !authedRef.current) return;
      authedRef.current = false;
      setAuthed(false);
      setLoyaltyPoints(0);
      toast.errorWithActions(
        "Купон, V point ашиглах бол дахин нэвтэрнэ үү. Бөглөсөн мэдээлэл хадгалагдана.",
        "Нэвтрэлтийн хугацаа дууссан",
        [
          {
            label: "Нэвтрэх",
            onClick: () => {
              keepDraftRef.current();
              router.push(LOGIN_HREF);
            },
          },
        ],
      );
    });
    return () => subscription.unsubscribe();
  }, [router]);

  const zone = watch("shipZone");
  const city = watch("shipCity");
  const detail = watch("shipDetail");
  const district = watch("shipDistrict");

  // Бүсийг хэрэглэгч сонгохоо больсон: хаягаа сонгомогц админы бүсийн
  // хүснэгтээс (B5b) бүс, түүнтэй хамт хүргэлтийн үнэ өөрөө тодорхойлогдоно.
  // Сервер яг ижил дүрмээр дахин бодох тул энэ нь зөвхөн харагдах үнийг зөв
  // байлгах — хэрэглэгч хямд бүс «сонгох» боломж байхгүй.
  const autoZone = React.useMemo(
    () => resolveZone(zones, { city, district, khoroo }),
    [zones, city, district, khoroo],
  );
  React.useEffect(() => {
    // Дүрэм таарахгүй хаяг (админ бүсээ бүрэн зураагүй) бол хүргэдэг бүсийн
    // эхнийхээр үнэлнэ — сервер ч ийм тохиолдолд ингэж бодно.
    const fallback = zones.find((z) => z.deliverable !== false) ?? zones[0];
    // Орон нутгийн дүрэмгүй хаяг — сервер (`resolveShipping`) хөдөөгийн
    // бүсээр үнэлдэг; ижил дүрмээр бодохгүй бол илгээх үед SHIPPING_CHANGED.
    const rural =
      city && city !== "Улаанбаатар"
        ? zones.find((z) => z.remote && z.deliverable !== false)
        : undefined;
    const next =
      autoZone ??
      (rural ? zoneKey(rural) : fallback ? zoneKey(fallback) : null);
    if (next) setValue("shipZone", next);
  }, [autoZone, zones, city, setValue]);
  const selectedZone = zones.find((z) => zoneKey(z) === zone) ?? zones[0];
  const zoneBlocked = selectedZone ? !selectedZone.deliverable : false;
  /**
   * Унаагаар явах хаяг (орон нутаг, R бүсийн дүүрэг) — үүдэнд хүргэдэггүй тул
   * дэлгэрэнгүй хаяг асуухгүй, хадгалсан хуучин хаягийн гэрийн хаяг ч
   * захиалгад орохгүй (сервер ч мөн адил хасна).
   */
  const remoteAddress = isRemoteAddress(zones, { city, district, khoroo });
  /** Хаяг бүрэн эсэх — бүс, хүргэлтийн үнэ зөвхөн үүний дараа гарна. */
  const hasAddress = Boolean(city && district && (detail || remoteAddress));
  /**
   * Хадгалсан хуучин хаяг хороогүй байх тохиолдол.
   *
   * Хороо нь `composeDetail`-аар чөлөөт текстийн эхэнд хадгалагддаг тул
   * `splitDetail` түүнийг сэргээдэг — гэхдээ cascade гарахаас өмнө хадгалсан
   * мөрүүдэд тэр угтвар байхгүй. Сервер одоо хороог шаарддаг тул ийм хаягийг
   * дуугүй өнгөрөөвөл хэрэглэгч «Хороогоо сонгоно уу» гэсэн хариуг захиалга
   * илгээсний ДАРАА, засах замгүйгээр л хардаг. Эндээс шууд гүйцээнэ.
   */
  const khorooMissing =
    Boolean(city && district && khoroo == null) &&
    khorooRequired(city, district);

  /**
   * Унаа явах газар бичүүлэх эсэх — хаяг тодорсны дараа л. Гэрийн хаяг
   * асуухаа больсон тул тэр нь цорын ганц хүргэх мэдээлэл болно.
   */
  const remoteZone = hasAddress && !zoneBlocked && remoteAddress;
  /** Хаягийн блокийн доор гарах цорын нэг мессеж (талбарууд popup дотор). */
  const addressError =
    // Хот, дүүргийг хэрэглэгч хаягийн цонхонд сонгодог — энд «Хот / аймгаа
    // сонгоно уу» гэвэл сонгох талбар нь харагдахгүй.
    (errors.shipCity || errors.shipDistrict
      ? "Хүргэлтийн хаягаа оруулна уу."
      : null) ??
    errors.shipDetail?.message ??
    errors.shipZone?.message ??
    null;
  /**
   * Хүргэлтийн төлбөр — ЗӨВХӨН хаяг бүрэн болсны дараа.
   *
   * Өмнө нь хаяг оруулаагүй байхад ч «хүргэдэг эхний бүс»-ийн үнээр тоо гарч,
   * бүтэн «Нийт төлөх» харагддаг байв — тэгээд орон нутгийн хаяг ороход тоо нь
   * үсэрдэг. Хэрэглэгчийн хүрэлгүйгээр өөрчлөгдсөн дүн бол захиалгын явцад
   * итгэл алдагдуулах хамгийн хүчтэй зөрүү; сагсны хуудас яг үүнээс болж
   * хүргэлтээ «Хаягаас хамаарна» гэдэг (cart/page.tsx). Энэ хуудас түүнтэй
   * нэг үг хэлнэ. Үнэгүй хүргэлтийн шатлал байхгүй тул тэр салаа ч байхгүй.
   */
  const shippingFee =
    !hasAddress || zoneBlocked || !selectedZone ? 0 : selectedZone.fee;

  // Points cover the goods only — never the delivery fee (questions.md №9).
  const maxLoyalty = Math.min(
    Math.floor(loyaltyPoints * loyaltyRules.redeemRate),
    Math.max(subtotal - discount, 0),
  );
  // Бэлгийн сан — сагс, багцын дэлгэрэнгүйтэй ижил цорын ганц эх сурвалж
  // (backlog A2). Сан унтраалттай / хоосон бол доорх тоймд «бэлэгтэй» гэж
  // амлахгүй: `GiftSamplePicker` өөрөө нуугддаг тул тэмдэглэгээ нь хэзээ ч
  // сонгох боломжгүй бэлгийг зааж байх ёсгүй. Модуль дотор кэштэй hook тул
  // нэмэлт хүсэлт гарахгүй, ачаалж амжаагүй үед `null` (тэмдэг гарахгүй).
  const giftPool = useGiftPool();
  // Бэлгийн 1мл дээж: купоны дараах барааны дүнгийн 200,000₮ тутамд 1,
  // хамгийн ихдээ GIFT_MAX_SAMPLES (src/lib/gift.ts). Хүргэлт, оноо
  // тооцогдохгүй; багц тусдаа эрх өгөхгүй. Санд байгаа ус × нэг уснаас авах
  // дээд тоо гэсэн БАГТААМЖААР дахин хумина — сануулга, тоймын мөр, picker
  // гурав нь биелэх боломжгүй тоо хэзээ ч хэлэх ёсгүй (4 ус / 5 эрх).
  const { allowance: giftAllowance } = giftSlotsFor(
    Math.max(subtotal - discount, 0),
    giftPool?.products.length ?? 0,
  );
  /** Эдлээгүй үлдсэн бэлгийн эрх — сануулга ба тоймын мөр хоёулаа үүнийг хардаг. */
  const giftRemaining = Math.max(giftAllowance - giftIds.length, 0);
  // Сагс, купон өөрчлөгдөхөд дээд хязгаар буурч болно — бичсэн дүнг ямагт
  // түүнд хумина, эс тэгвээс хуудас сервер хүлээж авахгүй дүн харуулна.
  const loyaltyApplied = Math.min(loyaltyWanted, maxLoyalty);
  /**
   * Арга хэмжээ / гар хямдралын мөрүүд (task 10). Мөрийн үнэ нь аль хэдийн
   * хямдарсан тул дүнд нөлөөлөхгүй — зөвхөн задаргаанд «яагаад» гэдгийг
   * хэлнэ. Сагс нээгдэхэд `applyLivePrices` үндсэн үнэ, шошгыг шинэчилнэ.
   */
  const saleBreakdown = React.useMemo(
    () =>
      saleBreakdownOf([
        ...items,
        // 16.7: event-д орсон бэлэн багцын нэмэлт хэсэг — барааны ижил
        // event-ийн мөртэй нийлнэ (SQL `order_bundle_event_rows`-тэй ижил).
        ...collections.map((c) => ({
          unitPrice: c.unitPrice,
          basePrice: c.unitPrice + (c.saleAmount ?? 0),
          qty: c.qty,
          saleLabel: c.saleLabel ?? null,
        })),
      ]),
    [items, collections],
  );
  /** Хямдралын дараах барааны дүн: хүргэлт, оноо хоёрын өмнөх суурь. */
  const goodsAfterDiscount = Math.max(subtotal - discount, 0);
  const total = Math.max(goodsAfterDiscount + shippingFee - loyaltyApplied, 0);
  // Сагс, хаяг, купон, оноо өөрчлөгдвөл серверийн өмнөх дүн хамааралгүй.
  React.useEffect(() => {
    setServerQuote(null);
  }, [items, collections, extras, coupon, loyaltyApplied, shippingFee]);
  /** Тоймын эцсийн дүн — сервер шинэ дүн хэлсэн бол түүгээр. */
  // Боолтын үнэ `expected`-д ороогүй (SQL тусад нь шалгана) тул энд нэмнэ.
  const shownTotal = (serverQuote?.totals.total ?? total) + packagingFee;
  /**
   * Энэ захиалгаас хуримтлагдах оноо. Суурь нь QPay-ээр төлөх дүн (`total`:
   * хүргэлттэй, купон ба V point хассан) — сан (`mark_order_paid`, 0189)-тай
   * ижил. Хаяг оруулаагүй үед хүргэлт 0 тул тоо хаяг орсны дараа өсч болно.
   */
  const pointsEarned = myTier
    ? pointsAtTierRate(total + packagingFee, tierByKey(myTier.tier).rate)
    : pointsEarnedFor(total + packagingFee, loyaltyRules);

  const contactName = watch("contactName") ?? "";
  const contactPhone = watch("contactPhone") ?? "";
  const savedAddress = addresses.find((a) => a.id === addressChoice);
  /**
   * Хүлээн авагч нь сонгосон хадгалсан хаягийнх хэвээр, зөв бөгөөд алдаагүй
   * бол талбаруудыг дахин асуухгүй — хаягийн карт дээр нэр, утас нь аль хэдийн
   * бичээстэй. Буруу утастай (хуучин «123») хаяг бүтэн форм хэвээр үлдэнэ.
   */
  const recipientCollapsed =
    !recipientEditing &&
    Boolean(savedAddress) &&
    contactName === savedAddress?.recipient &&
    contactPhone === savedAddress?.phone &&
    formSchema.shape.contactName.safeParse(contactName).success &&
    formSchema.shape.contactPhone.safeParse(contactPhone).success &&
    !errors.contactName &&
    !errors.contactPhone;

  function editRecipient() {
    setRecipientEditing(true);
    // Талбарууд дараагийн render-т л гарна.
    window.setTimeout(() => setFocus("contactName"), 0);
  }

  /** Popup-ыг одоогийн хаягийн утгаар нээнэ — дутуу хороог гүйцээх зам. */
  function openAddressWith(seed: AddressFormValue | null) {
    setAddressSeed(seed);
    setAddressOpen(true);
  }

  /** Popup-аас гарсан хаягийг формд тавиад сонгогдсон болгоно. */
  function applyDraft(form: AddressFormValue) {
    clearErrors(ADDRESS_FIELDS);
    setDraft(form);
    setAddressChoice(NEW_ADDRESS);
    setValue("shipCity", form.city);
    setValue("shipDistrict", form.district);
    setValue("shipDetail", form.detail);
    setKhoroo(form.khoroo);
  }

  function onAddressChoice(next: string) {
    setRecipientEditing(false);
    if (next === NEW_ADDRESS) {
      // Оруулсан хаяг байхгүй бол сонгох юм ч байхгүй — popup нээнэ.
      if (!draft) {
        openAddressWith(null);
        return;
      }
      setAddressChoice(NEW_ADDRESS);
      applyDraft(draft);
      return;
    }
    setAddressChoice(next);
    const a = addresses.find((x) => x.id === next);
    if (a) applyAddress(a);
  }

  // Төлбөрийн хуудас руу шилжиж байхад сагс аль хэдийн хоосорсон байдаг тул
  // хоосон төлөвийн оронд шилжиж байгааг харуулна. Буцаж ирээд захиалгаа
  // сэргээж байх зуур ч мөн адил — эс тэгвээс «Сагс хоосон» анивчина.
  if (restoring) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-28 text-center md:px-8">
        <Loader2 className="text-muted-foreground size-7 animate-spin" />
        <p className="text-muted-foreground text-sm">
          Захиалгын мэдээллийг сэргээж байна…
        </p>
      </div>
    );
  }

  if (leaving) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-28 text-center md:px-8">
        <Loader2 className="text-muted-foreground size-7 animate-spin" />
        <p className="text-muted-foreground text-sm">{leavingLabel}</p>
      </div>
    );
  }

  if (
    mounted &&
    items.length === 0 &&
    collections.length === 0 &&
    extras.length === 0
  ) {
    // Сагс дүүрэн байж болно — зүгээр л нэг ч мөр сонгоогүй байх. «Захиалах»
    // замаар ирсэн бол сагсны агуулга хамаагүй тул энэ зөвлөмж буруу болно.
    const nothingSelected = !buyNow && cartLineCount > 0;
    const droppedUnavailable = nothingSelected && unavailable.length > 0;
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-5 px-4 py-28 text-center md:px-8">
        <span className="bg-secondary flex size-16 items-center justify-center rounded-full">
          <ShoppingCart className="text-muted-foreground size-7" />
        </span>
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold">
            {droppedUnavailable
              ? "Сонгосон бараа захиалагдахгүй байна"
              : nothingSelected
                ? "Бараа сонгогдоогүй"
                : "Сагс хоосон байна"}
          </h1>
          <p className="text-muted-foreground text-sm text-balance">
            {droppedUnavailable
              ? `${quoteList(unavailable)} түр дууссан эсвэл зарагдахаа больсон тул захиалгаас хасагдлаа. Сагсандаа өөр хэмжээ эсвэл өөр бараа сонгоод дахин үргэлжлүүлнэ үү.`
              : nothingSelected
                ? "Сагснаасаа захиалах барааг чагтлаад дахин үргэлжлүүлнэ үү."
                : "Захиалга өгөхийн тулд эхлээд бараа нэмнэ үү."}
          </p>
        </div>
        <Button asChild size="lg">
          <Link href={nothingSelected ? "/cart" : "/catalog"}>
            {nothingSelected ? "Сагс руу буцах" : "Бараа үзэх"}
          </Link>
        </Button>
      </div>
    );
  }

  /**
   * «Дараа авахаар хадгалах» — захиалгыг бүтнээр нь (мөр + маягт) бүртгэлд
   * хадгална (`saved_checkouts`, 0116) — «Миний захиалга»-аас үргэлжлүүлнэ.
   * Мөрүүд сагснаас хасагдана: «Захиалах» дарахад сагсанд буцаж орно.
   *
   * Бүртгэлд хадгалдаг тул нэвтрэх шаардлагатай. Зочин нэвтрэх рүү очиж,
   * бөглөсөн нь ноорогоор (`keepDraft`) буцаж ирээд дахин дарна.
   */
  /**
   * «Миний захиалга» → «Захиалах»-аар ирсэн бол тэр хадгалсан захиалгын id
   * (saved-checkouts.ts). Хадгалсан нь захиалга үүсэх, дахин хадгалах,
   * эсвэл «Устгах» дарах хүртэл серверт үлдэнэ — буцаж гарвал алга болохгүй.
   */
  const resumedSavedId = mounted
    ? readResumedSaved(items, collections, extras)
    : null;

  /** Хадгалсан хуулбарыг серверээс авч хаяна — алдаа нь урсгал таслахгүй. */
  async function dropResumedSaved() {
    if (!resumedSavedId) return;
    clearResumedSaved();
    await deleteSavedCheckout(resumedSavedId).catch(() => {});
    void queryClient.invalidateQueries({ queryKey: SAVED_CHECKOUTS_QUERY_KEY });
  }

  /**
   * Хадгалсан захиалгыг checkout дотроос устгах (клиент, 2026-10): серверийн
   * хуулбар ба сагсанд буцаж орсон мөрүүд хоёулаа арилна.
   */
  async function deleteResumedSaved() {
    await confirm({
      title: "Хадгалсан захиалгыг устгах уу?",
      description: "Энэ захиалга «Дараа захиалах» жагсаалтаас устана.",
      confirmLabel: "Устгах",
      cancelLabel: "Буцах",
      destructive: true,
      action: async () => {
        await dropResumedSaved();
        setLeaving(true);
        removeOrdered();
        toast("Хадгалсан захиалга устгагдлаа.");
        router.push("/account/orders?tab=saved");
      },
    });
  }

  async function saveForLater() {
    if (!authed) {
      keepDraft();
      toast("Захиалгаа хадгалахын тулд нэвтэрнэ үү.");
      router.push(LOGIN_HREF);
      return;
    }
    setSavingForLater(true);
    setServerError(null);
    try {
      await postSavedCheckout({
        buyNow,
        items,
        collections,
        extras,
        draft: {
          values: getValues(),
          khoroo,
          address: draft,
          noteTags,
          giftIds,
          addressChoice,
          loyaltyWanted,
        } satisfies CheckoutDraft,
      });
    } catch {
      setServerError("Захиалгыг хадгалж чадсангүй. Дахин оролдоно уу.");
      setSavingForLater(false);
      return;
    }
    // Хадгалсан захиалгаас ирсэн бол хуучин хуулбар нь шинээр солигдоно.
    await dropResumedSaved();
    void queryClient.invalidateQueries({
      queryKey: SAVED_CHECKOUTS_QUERY_KEY,
    });
    setLeavingLabel("Хадгалж байна…");
    setLeaving(true);
    removeOrdered();
    toast.success(
      "«Миний захиалга» хэсгээс хүссэн үедээ захиалаарай.",
      "Захиалгаа хадгаллаа",
    );
    router.push("/account/orders?tab=saved");
  }

  const needsConsent =
    consentAsked || extras.some((e) => e.requiresConsent === true);

  async function onSubmit(values: FormValues) {
    // Zones we don't serve must never turn into an order.
    if (zoneBlocked) {
      setServerError("Энэ хаяг руу хүргэлт хийдэггүй. Өөр хаяг оруулна уу.");
      return;
    }
    // Хороогүй хуучин хаягаар захиалга илгээхгүй: сервер ямар ч байсан
    // татгалзана (`checkoutOrderSchema`), гэхдээ эндээс буцаавал хэрэглэгч
    // ЗАСАХ товчтойгоо хамт хариуг нь авна.
    if (khorooMissing) {
      setServerError(
        "Энэ хаягт хороо дутуу байна. «Хороогоо нэмэх»-ээр гүйцээнэ үү — хүргэлтийн төлбөр түүнээс тодорхойлогдоно.",
      );
      return;
    }
    // Унаа явах газар нь орон нутгийн захиалгын хүргэх хаягтай адил чухал —
    // бичигдээгүй бол захиалга үүсгэхийн оронд талбар руу нь буцаана.
    if (remoteZone && !(values.note ?? "").trim()) {
      setError("note", {
        message: "Ачаа очих унаа, буудлын нэрийг бичнэ үү.",
      });
      onInvalid({ note: true });
      return;
    }
    // Guests get one explicit heads-up that they forfeit V point before we
    // take their money (requirement_fb.md §5).
    if (!authed && !guestWarned.current) {
      setShowGuestWarning(true);
      return;
    }

    // Эрхээ БҮТЭН эдлээгүй бол нэг удаа сануулна — 600,000₮-ийн захиалга
    // гурван үнэгүй дээжээ орхиод төлбөр рүү орох ёсгүй.
    //
    // Нөхцөл нь `=== 0` байсан тул «2 эрхтэй, 1 сонгосон» гэсэн хамгийн
    // элбэг тохиолдол чимээгүй өнгөрдөг байв; тоймын мөр (`giftAllowance >
    // giftIds.length`) түүнийг аль хэдийн зөв тоолж байсан.
    if (giftRemaining > 0 && !giftWarned.current) {
      setShowGiftWarning(true);
      return;
    }
    if (needsConsent && !usedConsent) {
      setConsentError(true);
      document
        .getElementById("used-goods-consent")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    setSubmitting(true);
    setServerError(null);
    // Fold the quick-pick delivery options into the free-text note.
    const note = [
      // Хуучин chip харагдахгүй үед хадгалсан тэмдэглэл нь ч явахгүй.
      (packagingOn || (extrasOn && giftWrapOffered) ? [] : noteTags).join(
        " · ",
      ),
      values.note?.trim(),
    ]
      .filter(Boolean)
      .join(" — ");
    const payload = {
      ...values,
      shipKhoroo: khoroo,
      shipDetail: composeDetail(khoroo, remoteAddress ? "" : values.shipDetail),
      note: note || undefined,
      // Зөвхөн бүтэн сав (0238) — купон огт явуулахгүй.
      couponCode: authed && !couponHidden ? coupon?.code : undefined,
      deliverOn: values.deliverOn,
      loyaltyUsed: loyaltyApplied,
      // Нэвтэрсэн хэрэглэгчийн шинэ хаяг автоматаар хаягийн дэвтэрт орно
      // (клиент, 2026-12) — «Энэ хаягийг хадгалах» сонголт хасагдсан.
      // Давхардлыг сервер шүүнэ.
      saveAddress: authed && addressChoice === NEW_ADDRESS && draft != null,
      giftProductIds: giftIds,
      usedGoodsConsent: needsConsent && usedConsent,
      packaging:
        packagingFee > 0 && packaging
          ? { optionId: packaging.id, expectedPrice: packaging.price }
          : undefined,
      prizeSpinIds:
        authed && wheelOn && prizeSpinIds.length > 0 ? prizeSpinIds : undefined,
      items: items.map((i) => ({
        productId: i.productId,
        variantId: i.variantId,
        ml: i.ml,
        qty: i.qty,
      })),
      collections: collections.map((c) => ({
        collectionId: c.collectionId,
        type: c.type,
        ml: c.ml,
        qty: c.qty,
        memberVariantIds: c.members.map((m) => m.variantId),
      })),
      extras: extras.map((e) => ({
        extraVariantId: e.extraVariantId,
        qty: e.qty,
        expectedUnitPrice: e.unitPrice,
      })),
    };
    const signature = JSON.stringify(payload);
    // Хэрэглэгчийн баталсан дүн (§6.2 №5): тоймд харуулсан тоо — сервер
    // шинэ дүн хэлсэн бөгөөд захиалга өөрчлөгдөөгүй бол тэр дүн.
    const expected =
      serverQuote && serverQuote.key === signature
        ? serverQuote.totals
        : {
            subtotal,
            discount,
            loyaltyUsed: loyaltyApplied,
            shippingFee,
            total,
          };
    setExtraIssue(null);

    // Төлбөрийн хуудаснаас буцаж ирээд юу ч өөрчлөөгүй бол ШИНЭ захиалга
    // үүсгэхгүй: өмнөх захиалга нөөцөө барьсаар байгаа тул давхар захиалга
    // нь эх савны мл-ийг хоёр дахин түгжинэ. Өөрчилсөн бол шинэ захиалга —
    // хуучин нь reserve timeout-оор (pg_cron) өөрөө цуцлагдана.
    const pending = pendingRef.current;
    if (pending && pending.signature === signature) {
      const status = await fetchPendingStatus(pending.payToken);
      if (status === "pending" || status === "unknown") {
        setLeaving(true);
        removeOrdered();
        markReturnPoint(pending.payToken);
        router.push(`/pay/${pending.payToken}`);
        return;
      }
      clearPendingOrder();
      pendingRef.current = null;
      setPendingOrderNo(null);
    }

    // Идемпотентын түлхүүр — энэ CHECKOUT ОРОЛДЛОГОД нэг удаа. Хариу нь
    // замдаа алдагдаад хэрэглэгч дахин дарахад сервер ижил түлхүүрийг хараад
    // шинэ захиалга үүсгэхгүй. Захиалга амжилттай болмогц шинэчилнэ — дараа
    // нь өгөх захиалга нь тусдаа байх ёстой.
    requestIdRef.current ??= crypto.randomUUID();
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          expected,
          requestId: requestIdRef.current,
          // Хээнд (`signature`) ороогүй: захиалгын агуулга биш, төлөгдөөгүй
          // үлдвэл «Дараа захиалах» руу шилжүүлэх хуулбар (0124). Үргэлж
          // илгээнэ — `authed` нь нэвтрэлт шалгагдаж дуустал false байдаг тул
          // түүгээр шүүвэл хурдан дарсан хэрэглэгчийн хуулбар алга болдог байв.
          // Зочных бол сервер хаяна.
          snapshot: {
            buyNow,
            items,
            collections,
            extras,
            draft: {
              values: getValues(),
              khoroo,
              address: draft,
              noteTags,
              giftIds,
              addressChoice,
              loyaltyWanted,
            } satisfies CheckoutDraft,
          },
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (res.status === 429) {
          setServerError(
            data.message ??
              "Хэт олон хүсэлт илгээлээ. Түр хүлээгээд дахин оролдоно уу.",
          );
          return;
        }
        // A cart lives in localStorage and can outlive the catalogue. The
        // server refuses the order rather than quietly charging for whatever
        // survived, and the dead lines come back by variant id (the cart's
        // line key) so they can be cleared here.
        // Шагналын (гранд багц эсвэл бараа) үнэртэн дууссан — захиалга
        // үүсээгүй. Шагнал хадгалагдсан хэвээр; энэ удаад хасаад дахин дарахад
        // шагналгүйгээр үргэлжилнэ.
        if (data.error === "PRIZE_UNAVAILABLE") {
          setPrizeSpinIds([]);
          void queryClient.invalidateQueries({ queryKey: GRAND_PRIZES_KEY });
          setServerError(
            "Шагналын үнэртэн түр дууссан тул энэ захиалгад орсонгүй. Шагнал тань хадгалагдсан — «Төлбөр төлөх»-ийг дахин дарж шагналгүйгээр үргэлжлүүлнэ үү.",
          );
          return;
        }
        if (data.error === "ITEMS_UNAVAILABLE") {
          const ids: string[] = Array.isArray(data.variantIds)
            ? data.variantIds
            : [];
          for (const id of ids) removeLine(id);
          setServerError(
            ids.length > 0
              ? "Сагсан дахь зарим бараа худалдаанаас хасагдсан тул сагснаас чинь хаслаа. Үлдсэн барааг шалгаад дахин үргэлжлүүлнэ үү."
              : "Сагсан дахь бараа худалдаанд байхгүй болжээ. Сагсаа шинэчилнэ үү.",
          );
          return;
        }
        // Хэмжээ бүр дангаараа зарагдах ч НИЙЛБЭР нь эх савны үлдэгдлээс
        // давсан (10ml×2, эсвэл 10ml + 5ml). Сервер аль бараа, хэд болгохыг
        // нэрлэж буцаадаг тул мөрийг тэр дороо засаад юу өөрчилснөө хэлнэ —
        // «зарим бараа дууссан» гэсэн ерөнхий мессежээс хэрэглэгч юуг
        // засахаа таах ёсгүй.
        if (data.error === "INSUFFICIENT_STOCK") {
          const shortages: {
            variantId: string;
            name: string;
            ml: number;
            maxQty: number;
            collectionName?: string;
          }[] = Array.isArray(data.items) ? data.items : [];
          const notes: string[] = [];
          for (const short of shortages) {
            const label = `${short.name} ${short.ml}ml`;
            // Багцын гишүүнийг дангаар нь багасгах боломжгүй (багц бол нэг
            // мөр), «Захиалах» мөр ч сагсанд байхгүй — эдгээрийг зөвхөн
            // хэлнэ, хэрэглэгч өөрөө шийднэ.
            if (short.collectionName || buyNow) {
              notes.push(
                short.maxQty > 0
                  ? `${label} — дээд тал нь ${short.maxQty} ш`
                  : `${label} — үлдэгдэл хүрэлцэхгүй`,
              );
              continue;
            }
            if (short.maxQty > 0) {
              setQty(short.variantId, short.maxQty);
              notes.push(`${label} → ${short.maxQty} ш`);
            } else {
              removeLine(short.variantId);
              notes.push(`${label} — сагснаас хаслаа`);
            }
          }
          setServerError(
            notes.length > 0
              ? `Үлдэгдэл хүрэлцэхгүй байна: ${notes.join(", ")}. Шалгаад дахин үргэлжлүүлнэ үү.`
              : "Сонгосон барааны үлдэгдэл хүрэлцэхгүй байна. Тоо ширхэгээ багасгана уу.",
          );
          return;
        }
        // Дүн өөрчлөгдсөн (0149): купон, хүргэлт, үнэ. Сервер захиалгыг
        // үүсгээгүй — шинэ дүнг тоймд харуулаад «Шинэ дүнгээр захиалах».
        if (
          data.error === "COUPON_CHANGED" ||
          data.error === "SHIPPING_CHANGED" ||
          data.error === "TOTAL_CHANGED"
        ) {
          const totals = data.totals as ServerTotals;
          if (data.error === "COUPON_CHANGED" && coupon) {
            // Купоны дүнг эх сурвалж дээр нь засна — талбар ч шинэ дүнг хэлнэ.
            setCartCoupon(
              totals.discount > 0
                ? {
                    code: coupon.code,
                    discount: totals.discount,
                    pct: coupon.pct ?? null,
                    // Бүтэн сав купонд хамрагдахгүй (0238) — суурь нь
                    // хамрагдах дүн.
                    base: couponEligibleSubtotal,
                    excluded: coupon.excluded,
                  }
                : null,
            );
          }
          setServerQuote({ key: signature, totals });
          setServerError(
            data.error === "COUPON_CHANGED"
              ? "Купоны хөнгөлөлт өөрчлөгдсөн байна. Шинэ дүнг шалгаад дахин батална уу."
              : data.error === "SHIPPING_CHANGED"
                ? "Хүргэлтийн үнэ өөрчлөгдсөн байна. Шинэ дүнг шалгаад дахин батална уу."
                : "Захиалгын дүн өөрчлөгдсөн байна. Шинэ дүнг шалгаад дахин батална уу.",
          );
          return;
        }
        // Нэмэлт барааны үнэ шинэчлэгдсэн — сагсны үнийг шинэчилж дахин
        // батлуулна (сервер чимээгүй солихгүй).
        // Бэлгийн боолт (0226): үнэ шинэчлэгдсэн бол сонголтын үнийг
        // солиод дахин батлуулна; дууссан / хаагдсан бол сонголтыг болиулна.
        if (data.error === "PACKAGING_PRICE_CHANGED") {
          if (packaging && typeof data.price === "number") {
            setPackaging({ ...packaging, price: data.price });
          }
          setPackagingReload((n) => n + 1);
          setServerError(
            "Бэлгийн боолтын үнэ шинэчлэгдсэн байна. Шинэ дүнг шалгаад дахин батална уу.",
          );
          return;
        }
        if (
          data.error === "PACKAGING_UNAVAILABLE" ||
          data.error === "PACKAGING_DISABLED"
        ) {
          setPackaging(null);
          setPackagingReload((n) => n + 1);
          setServerError(
            "Сонгосон бэлгийн боолт дууссан тул хаслаа. Өөр боолт сонгох эсвэл боолтгүйгээр дахин батална уу.",
          );
          return;
        }
        if (data.error === "EXTRA_PRICE_CHANGED") {
          useCart.getState().setExtraPrices(data.prices ?? {});
          setServerError(
            "Үнэ шинэчлэгдсэн байна. Шинэ үнийг шалгаад дахин батална уу.",
          );
          return;
        }
        if (
          data.error === "EXTRA_QTY_UNAVAILABLE" ||
          data.error === "LEFTOVER_ALREADY_SOLD"
        ) {
          const line = extras.find((e) => e.key === data.extraVariantId);
          const sold = data.error === "LEFTOVER_ALREADY_SOLD";
          const available = sold ? 0 : Number(data.available ?? 0);
          setExtraIssue({
            key: data.extraVariantId,
            name: line?.name ?? "Нэмэлт бараа",
            available,
            sold,
          });
          setServerError(
            sold
              ? "Энэ үлдэгдэлтэй шил саяхан зарагдсан байна."
              : `Таны сонгосон ${numAblative(Number(data.requested ?? line?.qty ?? 0))} ${available} ширхэг үлдсэн байна.`,
          );
          return;
        }
        // Хуучин сагсны мөр зөвшөөрлийн тэмдэггүй байж болно — сервер хэлсэн
        // үед checkbox-ыг гаргаж асууна.
        if (data.error === "USED_GOODS_CONSENT_REQUIRED") {
          setConsentAsked(true);
          setConsentError(true);
          setServerError("Хэрэглэсэн барааны нөхцөлийг зөвшөөрнө үү.");
          return;
        }
        if (data.error === "EXTRA_UNAVAILABLE") {
          useCart.getState().removeExtra(data.extraVariantId);
          setServerError(
            "Сагсан дахь нэмэлт бараа худалдаанаас хасагдсан тул сагснаас чинь хаслаа. Үлдсэн барааг шалгаад дахин үргэлжлүүлнэ үү.",
          );
          return;
        }
        if (data.error === "VIAL_UNAVAILABLE") {
          const perfume = items.find((i) => i.productId === data.productId);
          setServerError(
            perfume && data.ml
              ? `${perfume.name}-ийн ${data.ml}ml-ийн сав дууссан тул одоогоор захиалах боломжгүй. Өөр хэмжээ сонгоно уу.`
              : "Сонгосон хэмжээний сав дууссан тул одоогоор захиалах боломжгүй. Өөр хэмжээ сонгоно уу.",
          );
          return;
        }
        // V point энэ хооронд өөр захиалгад зарцуулагдсан (0144). Сервер
        // дүнг чимээгүй өөрчлөхгүй — шинэ үлдэгдлийг тоймд харуулж, хэрэглэгч
        // ашиглах оноогоо дахин сонгоод «Захиалах»-ыг дахин дарна.
        if (data.error === "LOYALTY_CHANGED") {
          const available =
            typeof data.available === "number" ? data.available : 0;
          setLoyaltyPoints(
            loyaltyRules.redeemRate > 0
              ? Math.floor(available / loyaltyRules.redeemRate)
              : 0,
          );
          setLoyaltyWanted((w) => Math.min(w, available));
          setServerError(
            "Таны V point өөрчлөгдсөн байна. Ашиглах оноогоо дахин сонгоно уу.",
          );
          return;
        }
        // Захиалга үүсэх ЗУУР өөр хүн нөөцийг авсан (computeSummary цэвэр
        // өнгөрсөн). Сагснаас барааг нь нэрлэж чадвал хэлнэ.
        const racedName =
          data.error === "OUT_OF_STOCK" && data.productId
            ? (items.find((i) => i.productId === data.productId)?.name ??
              collections.find((c) =>
                c.members.some((m) => m.productId === data.productId),
              )?.name ??
              null)
            : null;
        setServerError(
          data.error === "EMPTY_CART"
            ? "Сагс хоосон байна — бараагаа дахин нэмнэ үү."
            : data.error === "BOTTLE_UNAVAILABLE"
              ? // Савны түгжээ (0095): бараа өөрөө байгаа ч тэр хэмжээг цутгах
                // сав дууссан — өөр хэмжээгээр нь авч болно.
                "Сонгосон хэмжээний сав түр дууссан байна. Сагснаасаа өөр хэмжээ сонгоод дахин оролдоно уу."
              : data.error === "OUT_OF_STOCK"
                ? racedName
                  ? `«${racedName}» таныг маягтаа бөглөж байх зуур дууслаа. Сагснаасаа хасаад дахин оролдоно уу.`
                  : "Уучлаарай, зарим бараа дууссан байна."
                : data.error === "BUNDLE_UNAVAILABLE"
                  ? "Сагсан дахь багц худалдаанд байхгүй болсон байна. Багцаа шинэчилнэ үү."
                  : data.error === "DETAIL_REQUIRED"
                    ? "Хаягийн байр, орц, тоотоо оруулна уу."
                    : data.error === "ZONE_UNAVAILABLE"
                      ? "Энэ хаяг руу хүргэлт хийх боломжгүй байна."
                      : data.error === "DELIVERY_DAY_BLOCKED"
                        ? `Сонгосон өдөр ${DELIVERY_BLACKOUT_LABEL.toLowerCase()} тул хүргэлт хийгдэхгүй. Өөр өдөр сонгоно уу.`
                        : data.error === "LOGIN_REQUIRED"
                          ? "Купон, V point ашиглахын тулд нэвтэрнэ үү."
                          : data.error === "AUTH_UNAVAILABLE"
                            ? "Нэвтрэлтийг шалгаж чадсангүй. Хэдэн секунд хүлээгээд дахин оролдоно уу."
                            : // Ижил захиалга аль хэдийн боловсруулагдаж байна —
                              // дахин дарвал давхар захиалга болох тул зогсооно.
                              data.error === "ORDER_PENDING"
                              ? "Таны захиалга боловсруулагдаж байна. Хэдэн секунд хүлээгээд «Захиалга хайх» хэсгээс шалгана уу."
                              : data.error === "ORDER_TOO_LARGE"
                                ? "Захиалгын дүн хэт их байна. Тоогоо багасгана уу."
                                : data.error === "EXTRAS_DISABLED"
                                  ? "Нэмэлт бараа одоогоор захиалах боломжгүй байна. Сагснаасаа хасаад дахин оролдоно уу."
                                  : "Захиалга үүсгэхэд алдаа гарлаа. Дахин оролдоно уу.",
        );
        return;
      }
      const order = await res.json();
      // Захиалга үүссэн — эндээс хойш хуудас зөвхөн шилжих төлөвт байна.
      setLeaving(true);
      // Түлхүүрээ суллана: дараагийн захиалга бол өөр захиалга. Үлдээвэл
      // ижил сесс дотор хийсэн хоёр дахь захиалга нэгдүгээрийнх нь хариуг
      // авна.
      requestIdRef.current = null;
      // Хадгалсан захиалгаас ирсэн бол одоо л жинхэнэ захиалга болсон —
      // хуулбар нь хэрэггүй. Төлөгдөөгүй үлдвэл 30 минутын дараа «Дараа
      // захиалах» руу өөрөө буцна (0124).
      void dropResumedSaved();
      // Хасахаас ӨМНӨ хуулна: төлбөрийн хуудаснаас буцвал мөр, маягт хоёул
      // сэргэж, өөрчлөөгүй бол энэ захиалга руу шууд буцна (pending-order.ts).
      if (order.payToken) {
        const cart = useCart.getState();
        savePendingOrder<CheckoutDraft>({
          payToken: order.payToken,
          orderNo: order.orderNo,
          signature,
          savedAt: Date.now(),
          draft: {
            values: getValues(),
            khoroo,
            address: draft,
            noteTags,
            giftIds,
            addressChoice,
            loyaltyWanted,
          },
          buyNow,
          items,
          collections,
          extras,
          coupon: cart.coupon,
        });
      }
      // Зөвхөн захиалагдсан (сонгосон) мөрүүд сагснаас хасагдана.
      removeOrdered();
      // The payment page is server-rendered from `pay_token`, so nothing about
      // the order rides in sessionStorage any more: the link survives a reload,
      // a new tab, and being opened on the customer's phone.
      //
      // `push`, `replace` биш: «Буцах» нь бараан хуудас руу биш, хаягаа
      // оруулсан энэ хуудас руу ирэх ёстой (клиент, 2026-10).
      if (order.payToken) {
        markReturnPoint(order.payToken);
        router.push(`/pay/${order.payToken}`);
        return;
      }
      // Demo mode (no database) issues no token — there is nothing to pay.
      sessionStorage.setItem(
        "vonscent-last-order",
        JSON.stringify({
          orderNo: order.orderNo,
          total: order.total,
          paymentMethod: order.paymentMethod,
          contactName: values.contactName,
          deliverOn: values.deliverOn ?? null,
        }),
      );
      router.replace("/order/success");
    } catch {
      // `fetch` нь серверийн хариу БИШ, холболт өөрөө тасрахад throw хийнэ:
      // сүлжээгүй, DNS, холболт тасрах — гар утасны дата дээр энгийн явдал.
      // Энэ салаа байхгүй үед товч «Илгээж байна…»-аас буцаад ямар ч
      // мессеггүй хэвийн болдог тул хэрэглэгч товчийг эвдэрсэн гэж үзээд
      // дахин дардаг. Захиалга үүссэн эсэх нь тодорхойгүй тул дахин
      // оролдохыг санал болгохын зэрэгцээ хаанаас шалгахыг нь ч хэлнэ.
      setServerError(
        "Сүлжээнд холбогдож чадсангүй. Интернэтээ шалгаад дахин оролдоно уу — захиалга үүссэн бол «Захиалга хайх» хэсгээс дугаар, утсаараа олно.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  // Хуучин үнэгүй «Бэлгийн боолт хийлгэх» — ЗӨВХӨН `packaging_options` хаалттай
  // үед: `extras_shop` хаалттай эсвэл боодлын бараа байхгүй бол.
  const freeWrapChip = (
    <div className="space-y-2">
      <Label>
        <OptionalLabel>Бэлгийн боолт</OptionalLabel>
      </Label>
      <div className="flex flex-wrap gap-2">
        {NOTE_OPTIONS.map((opt) => {
          const on = noteTags.includes(opt);
          return (
            <button
              key={opt}
              type="button"
              aria-pressed={on}
              onClick={() =>
                setNoteTags((t) =>
                  on ? t.filter((x) => x !== opt) : [...t, opt],
                )
              }
              className={`rounded-full px-3 py-1.5 text-sm ${
                on
                  ? "bg-foreground text-background"
                  : "bg-secondary hover:bg-accent"
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-352 px-4 pt-4 md:px-8 md:pt-8 md:pb-24 lg:pb-8">
      {confirmDialog}
      <form
        onSubmit={handleSubmit(onSubmit, onInvalid)}
        // Шалгалтыг Zod + талбарын доорх мессеж хийнэ; browser-ийн англи
        // bubble (жишээ нь type="email") түүнээс түрүүлж гарахгүй.
        noValidate
        // `minmax(0,1fr)`: загваргүй `grid`-ийн багана агуулгынхаа min-content
        // хүртэл тэлдэг. Бэлгийн дээжийн хэвтээ мөр (overflow-x-auto) нь дотроо
        // гүйхийн оронд баганыг ~960px болгож, iPhone 15 (393px) дээр хуудас
        // бүхэлдээ zoom out болж хажуу тийш гүйдэг байв.
        className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-10"
      >
        <div className="space-y-6">
          {/* «Сагс руу буцах» линк байхгүй: сагс нь толгойн навигацид ямагт
              байдаг, харин захиалгын хуудсын толгойд гарц тавих нь эндээс
              гарах сонголтыг хамгийн түрүүнд уншуулна.

              Гарчиг зүүн баганад: хоёр баганын дээр байхдаа тоймыг ~68px доош
              түлхэж, хуудас нээгдэх мөчид «Төлбөр төлөх» дэлгэцээс хагас
              гардаг байв — картын `max-h` нь sticky үеийн `top-24`-өөр
              бодогддог. Одоо тойм толгойн доор шууд эхэлнэ.

              Утсан дээр нуугдана: толгой аль хэдийн «Захиалга» гэж бичдэг
              тул давхар гарчиг ~80px зай эзэлдэг байв (хүслийн жагсаалт,
              бүртгэлийн хуудсуудтай ижил `hidden md:block`). */}
          <h1 className="mb-8 hidden font-serif text-2xl font-semibold tracking-tight sm:text-3xl md:block">
            Захиалга өгөх
          </h1>

          {/* Төлбөрийн хуудаснаас буцаж ирсэн — юу болохыг нь хэлнэ, эс
              тэгвээс дахин дарахад хоёр дахь захиалга үүсэх гэж айна. */}
          {pendingOrderNo && (
            <div className="bg-secondary flex items-start gap-3 rounded-2xl px-4 py-3.5 text-sm">
              <Clock className="text-muted-foreground mt-0.5 size-4 shrink-0" />
              <p>
                <strong className="font-semibold">{pendingOrderNo}</strong>{" "}
                захиалгын төлбөр хүлээгдэж байна. Мэдээллээ өөрчлөхгүй бол
                «Төлбөр төлөх» дарахад тэр захиалгаа шууд үргэлжлүүлнэ.
              </p>
            </div>
          )}

          {/* Guest prompt: register to earn loyalty points */}
          {mounted && !authed && (
            <div className="bg-secondary rounded-2xl px-4 py-3.5 text-sm">
              <p>
                <Link
                  href={REGISTER_HREF}
                  onClick={keepDraft}
                  className="font-semibold underline-offset-2 hover:underline"
                >
                  Бүртгүүлээд
                </Link>{" "}
                {pointsEarned > 0 ? (
                  <>
                    энэ захиалгаас{" "}
                    <strong className="tabular-nums">
                      {pointsEarned.toLocaleString("mn-MN")} V point
                    </strong>{" "}
                    цуглуулаарай.
                  </>
                ) : (
                  "захиалга бүртээ V point цуглуулаарай."
                )}{" "}
                Зочноор захиалга хийвэл оноо хуримтлуулахгүй.
              </p>
            </div>
          )}

          {/* Хүргэлтийн хаяг — хадгалсан хаягууд + popup-аар нэмсэн шинэ хаяг */}
          <CheckoutSection
            id="checkout-address"
            step={1}
            title="Хүргэлтийн хаяг"
          >
            <SavedAddresses
              addresses={authed ? addresses : []}
              value={addressChoice}
              onChange={onAddressChoice}
              draft={draft}
              onAddNew={() => openAddressWith(null)}
              onEditDraft={() => openAddressWith(draft)}
            />

            {/* Хаягийн талбарууд popup дотор амьдардаг тул алдаа нь энд —
                `role="alert"`-тай, дэлгэц уншигчид зарлагдана. */}
            <FieldError
              id="checkout-address"
              message={addressError ?? undefined}
            />

            {/* Хороо дутуу хуучин хаяг — хаалт биш, гүйцээх зам. Бүс ба
                хүргэлтийн үнэ хороо дээр тогтдог тул үүнийг үнийн мөрийн
                ӨМНӨ хэлнэ: доорх тоо хараахан эцсийнх биш. */}
            {khorooMissing && (
              <div className="bg-secondary space-y-2.5 rounded-xl px-3 py-2.5 text-sm">
                <p>
                  Энэ хаягт <strong>хороо</strong> бичигдээгүй байна. Хүргэлтийн
                  төлбөр хорооноос хамаардаг тул гүйцээнэ үү.
                </p>
                {/* Энэ блок өөрөө `bg-secondary` тул `variant="secondary"`
                    товч нь дэвсгэртэйгээ ижил дүүргэлттэй болж, дарагдах зүйл
                    мэт уншигдахаа больдог. Блок доторх цорын ганц үйлдэл тул
                    үндсэн товч болно. */}
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    openAddressWith({
                      city,
                      district,
                      khoroo: null,
                      detail,
                    })
                  }
                >
                  Хороогоо нэмэх
                </Button>
              </div>
            )}

            {/* Бүс сонгох талбар байхаа больсон — хаягаас гарсан бүс, үнийг л
                харуулна. */}
            {hasAddress && selectedZone && (
              <div className="bg-secondary flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Truck className="size-4" />
                  Хүргэлт
                </span>
                <span className="font-medium">
                  {zoneBlocked ? "хүргэлтгүй" : formatPrice(selectedZone.fee)}
                </span>
              </div>
            )}

            {deliveryDays.length > 0 && (
              <Field label="Хүргүүлэх өдөр" error={errors.deliverOn?.message}>
                <Select
                  value={chosenDay ?? ""}
                  onValueChange={(v) => {
                    setValue("deliverOn", v);
                    clearErrors("deliverOn");
                  }}
                >
                  <SelectTrigger className={TOUCH_FIELD}>
                    <SelectValue placeholder="Сонгох" />
                  </SelectTrigger>
                  <SelectContent>
                    {deliveryDays.map((day) => {
                      const blocked = blockedDays.has(day);
                      return (
                        <SelectItem key={day} value={day} disabled={blocked}>
                          {formatDeliveryDay(day)}
                          {blocked && (
                            <span className="text-muted-foreground">
                              {` · ${DELIVERY_BLACKOUT_LABEL}`}
                            </span>
                          )}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
                {allDaysBlocked && (
                  <p className="text-destructive mt-1.5 text-xs">
                    Ойрын {MAX_PREORDER_DAYS} хоногт дотоод ажилтай тул хүргэлт
                    хийх боломжгүй байна. Дэлгэрэнгүйг утсаар лавлана уу.
                  </p>
                )}
                <DeliveryNotes phone={storePhone ?? SUPPORT_PHONE} />
              </Field>
            )}

            {/* Бүс сонгох хяналт устсан тул «өөр бүс сонго» гэж хэлэх газар
                байхгүй — гарц нь өөр хаяг оруулах, эсвэл залгах хоёр л. */}
            {zoneBlocked && (
              <div className="bg-destructive/10 space-y-2.5 rounded-xl px-3 py-2.5 text-sm">
                <p className="text-destructive">
                  Уучлаарай, энэ хаяг руу хүргэлт хийдэггүй.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => openAddressWith(draft)}
                  >
                    Өөр хаяг оруулах
                  </Button>
                  {storePhone && (
                    <Button asChild variant="secondary" size="sm">
                      <a href={`tel:${storePhone}`}>{storePhone} руу залгах</a>
                    </Button>
                  )}
                </div>
              </div>
            )}

            {/* Орон нутагт ачаа унаагаар явдаг тул «унаа явах газар» нь
                заавал: өмнө нь үүнийг «(заавал биш)» гэж шошголсон талбарт
                шаарддаг байсан — шалгалтгүй, зөрчилтэй. Одоо бүс нь алслагдсан
                үед энэ талбар нэр, шаардлагаа хоёуланг нь солино. */}
            <Field
              label={
                remoteZone ? (
                  "Унаа явах газар"
                ) : (
                  <OptionalLabel>Нэмэлт мэдээлэл</OptionalLabel>
                )
              }
              error={errors.note?.message}
              hint={
                remoteZone
                  ? "Бид ачааг таны заасан унаанд тавьж өгнө. Унаа хаанаас хөдөлдөг, такси эсвэл автобусны аль нь, хэдэн цаг хүртэл явдгийг бичнэ үү."
                  : "Хүргэлтийн ачаалал болон түгжрэл зэргээс үүдэн заасан цагт хүргэгдэхгүй байх боломжтой."
              }
            >
              <NoteInput
                {...register("note")}
                // «Унаа явах газар»-ын жишээ утсан дээр 3 мөр — 2 мөрт
                // тасарч дутуу харагддаг байв. md-ээс дээш 2 мөр хангалттай
                // (энгийн тэмдэглэлийн md:h-10 нэг мөр).
                {...(remoteZone && { rows: 3, className: "md:h-16" })}
                placeholder={
                  remoteZone
                    ? "Тэнгэр плаза, Хэнтий Бор-Өндөрийн таксинд тавих, орой 18:00 хүртэл унаа явдаг гэх мэт"
                    : "Дэлгүүрт үлдээлгэх, нэмэлт дугаар, оройн цагаар хүргэх гэх мэт"
                }
              />
            </Field>

            {packagingOn ? (
              packagingOffered && (
                <CheckoutPackaging
                  value={packaging}
                  onChange={setPackaging}
                  reloadKey={packagingReload}
                />
              )
            ) : extrasOn ? (
              <CheckoutGiftWrap
                fallback={freeWrapChip}
                onOfferedChange={setGiftWrapOffered}
              />
            ) : (
              freeWrapChip
            )}
          </CheckoutSection>

          {/* Хүлээн авагч — талбарууд зориуд хоосон эхэлнэ (дансны нэр, утсаар
              бөглөхгүй), хаяг сонгоход л бөглөгдөнө. Хадгалсан хаягийн хүн
              хэвээр бол нэг мөр — хаягийн карт дээрх мэдээллийг давтахгүй. */}
          <CheckoutSection
            id="checkout-recipient"
            step={2}
            title="Хүлээн авагчийн мэдээлэл"
          >
            {/* `grid-cols-1` = minmax(0,1fr): загваргүй `grid`-ийн багана хамгийн
                өргөн мөрийн min-content-оос нарийсдаггүй. Нэр · утас ·
                «Өөр хүн хүлээн авах» мөр нь `nowrap` тул утсан дээр баганыг
                картаас гадагш сунгаж, имэйлийн талбарыг ч дагуулж гаргадаг байв. */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {recipientCollapsed ? (
                <div className="bg-secondary flex items-center gap-3 rounded-xl py-1.5 pr-1.5 pl-3 text-sm sm:col-span-2">
                  <UserRound className="text-muted-foreground size-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-medium">{contactName}</span>
                    <span className="text-muted-foreground">
                      {" "}
                      · {contactPhone}
                    </span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="shrink-0 text-xs"
                    onClick={editRecipient}
                  >
                    Өөр хүн хүлээн авах
                  </Button>
                </div>
              ) : (
                <>
                  {/* `autoComplete` нь утсан дээрх хамгийн том хэмнэлт: Chrome-ийн
                      автобөглөлт энэ хоёр талбарыг нэг товшилтоор дүүргэдэг.
                      Нэрийг `name` биш `shipping name` гэж тэмдэглэв — хүлээн
                      авагч нь захиалагч өөрөө байх албагүй (бэлэг). */}
                  <Field label="Нэр" error={errors.contactName?.message}>
                    <Input
                      className={TOUCH_FIELD}
                      {...register("contactName")}
                      placeholder="Хүлээн авах хүний нэр"
                      autoComplete="shipping name"
                    />
                  </Field>
                  <Field label="Утас" error={errors.contactPhone?.message}>
                    <Input
                      className={TOUCH_FIELD}
                      {...register("contactPhone")}
                      placeholder="99112233"
                      type="tel"
                      inputMode="numeric"
                      // Монголын дугаар 8 орон — 11 оронтой (улсын код түрүүлсэн)
                      // дугаарыг илгээх хүртэл хүлээж байгаад буцаах нь хожуу.
                      maxLength={8}
                      autoComplete="shipping tel-national"
                    />
                  </Field>
                </>
              )}
              {/* Заавал биш. Зочин хэрэглэгчийн хувьд захиалгаа дахин олох
                  шууд зам нь энэ хаяг руу ирэх линк — эс тэгвээс зөвхөн
                  захиалгын дугаар + утсаараа /order/find-ээс хайна. */}
              <Field
                label={<OptionalLabel>Имэйл</OptionalLabel>}
                error={errors.contactEmail?.message}
                hint="Бөглөсөн тохиолдолд захиалгын мэдээлэл болон хүргэлтийн төлөв хянах холбоос илгээгдэнэ."
              >
                <Input
                  className={TOUCH_FIELD}
                  {...register("contactEmail")}
                  placeholder="name@example.com"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                />
              </Field>
            </div>
          </CheckoutSection>

          {/* Бэлгийн 1мл дээж — эрхийн тоогоор, зөвхөн админы сангаас. */}
          {mounted && (
            <div
              id="checkout-gift"
              tabIndex={-1}
              className="scroll-mt-24 focus:outline-none"
            >
              <GiftSamplePicker
                step={3}
                allowance={giftAllowance}
                goodsAfterDiscount={goodsAfterDiscount}
                value={giftIds}
                onChange={setGiftIds}
              />
            </div>
          )}

          {mounted && (
            <CheckoutPrize
              enabled={authed && wheelOn}
              value={prizeSpinIds}
              onChange={setPrizeSpinIds}
            />
          )}
        </div>

        {/* Summary.
            Десктоп дээр карт нь дэлгэцийн өндрөөс хэтрэхгүй: дүн ба «Төлбөр
            төлөх» доод хэсэгт ямагт харагдана, илүү гарсан агуулга нь дээд
            хэсэг дотроо гүйнэ. Өмнө нь ~1340px карт наалдах зайгүй байсан тул
            товч 1366×768 дээр ч fold-оос доош ордог байв. */}
        <div className="lg:sticky lg:top-24 lg:self-start">
          <Card className="overflow-hidden lg:flex lg:max-h-[calc(100dvh-7rem)] lg:flex-col">
            <CardContent className="space-y-4 p-5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
              <h2 className="text-lg font-semibold">Захиалгын дэлгэрэнгүй</h2>

              {unavailable.length > 0 && (
                <p
                  role="status"
                  className="bg-destructive/10 text-destructive rounded-xl px-3 py-2.5 text-sm text-balance"
                >
                  {quoteList(unavailable)} түр дууссан эсвэл зарагдахаа больсон
                  тул захиалгаас хасагдлаа.
                </p>
              )}

              {mounted && (
                <OrderLines
                  items={items}
                  collections={collections}
                  extras={extras}
                  editable
                  buyNow={buyNow}
                  onUnavailable={addUnavailable}
                />
              )}

              <div className="gold-rule" />

              {/* Хямдруулах ХЭРЭГСЛҮҮД эхэлж, тооцооны мөрүүд дараа нь.
                  Өмнө нь оноо нь хүргэлт ба нийт дүнгийн ХООРОНД сууж
                  байсан тул дүн хэрхэн гарсныг дээрээс доош уншиж
                  болдоггүй байв. */}
              <div className="space-y-2.5">
                {/* Купон — зөвхөн нэвтэрсэн хэрэглэгчид (0104). Зочинд
                    яг энэ байрлалд нэвтрэх нэг мөр. */}
                {/* Зөвхөн бүтэн сав (0238): купон үйлчлэхгүй тул хэсэг нь
                    огт харагдахгүй — «Шууд захиалах» ч, сагс ч адил. */}
                {mounted && authed ? (
                  couponHidden ? null : (
                    <CouponField
                      applied={coupon}
                      autoApplied={couponAutoApplied}
                      offers={offers}
                      code={code}
                      onCodeChange={setCode}
                      onApply={applyCoupon}
                      applying={applying}
                      loading={offersLoading}
                      message={couponMsg}
                      onPick={pickCoupon}
                      onRemove={clearCoupon}
                    />
                  )
                ) : (
                  mounted &&
                  authChecked && (
                    <GuestPerksPrompt
                      href={LOGIN_HREF}
                      onNavigate={keepDraft}
                    />
                  )
                )}

                {mounted && authed && maxLoyalty > 0 && (
                  <LoyaltyField
                    value={loyaltyApplied}
                    onChange={setLoyaltyWanted}
                    max={maxLoyalty}
                    balance={loyaltyPoints}
                    redeemRate={loyaltyRules.redeemRate}
                  />
                )}
              </div>

              {/* Хэрэгслүүд ба тооцооны хооронд зураас биш зай — нэг картад
                  дөрвөн хуваагч хэт хэсэгчилсэн харагддаг байв. */}
              {/* Тооцоо: хасагдах нь «−», хүргэлт нь «+». Тэмдэггүй багана
                  дээр 8,000₮ гэсэн тоо нэмэгдэж байна уу, хасагдаж байна уу
                  гэдэг зөвхөн шошгоноос таамаглагддаг байсан. */}
              <div className="space-y-2.5">
                {/* Захиалгын баримттай НЭГ эх сурвалж (`orderSummaryRows`):
                    Үндсэн үнийн нийлбэр → багц → арга хэмжээ / хямдрал →
                    купон → V point. Хүргэлтийг доор өөрөө зурна (бүс,
                    «Хаягаас хамаарна»). */}
                {orderSummaryRows(
                  {
                    subtotal,
                    grossSubtotal,
                    saleBreakdown,
                    discount,
                    couponCode: couponHidden ? null : (coupon?.code ?? null),
                    couponPct: couponHidden ? null : (coupon?.pct ?? null),
                    loyaltyUsed: loyaltyApplied,
                    shippingFee,
                    packagingFee,
                    packagingName: packaging?.name ?? null,
                  },
                  { shipping: false },
                ).map((row) => (
                  <SummaryRow key={row.label} {...row} />
                ))}
                {/* Бэлэг нь тоймд ил мөр болж байж л «захиалгад юу орсон бэ»
                    гэдгийн хэсэг болно — эс тэгвээс хуудасны дунд сонгоод
                    мартчихдаг, хасагдсаныг нь ч мэдэхгүй өнгөрдөг. */}
                {prizeSpinIds.length > 0 && (
                  <SummaryRow
                    label={`Азын хүрдний шагнал × ${prizeSpinIds.length}`}
                    value="Үнэгүй"
                    credit
                  />
                )}
                {giftIds.length > 0 && (
                  <SummaryRow
                    label={`Бэлэг · ${giftPool?.sampleMl ?? 1}мл дээж × ${giftIds.length}`}
                    value="Үнэгүй"
                    credit
                  />
                )}
                {/* Ашиглаагүй эрхийг тоймд хэлнэ: хэрэглэгч энэ багана дээр
                    дүнгээ шалгаж байхдаа л «би юу авах гэж байна» гэдгийг
                    эцэслэн уншдаг. */}
                {giftRemaining > 0 && (
                  <button
                    type="button"
                    onClick={goToGifts}
                    className="text-gold-strong flex w-full items-baseline justify-between gap-3 text-left text-sm underline-offset-4 hover:underline"
                  >
                    <span className="min-w-0">
                      Бэлгийн {giftRemaining} дээж сонгоогүй байна
                    </span>
                    <span className="shrink-0">Сонгох</span>
                  </button>
                )}
                {/* Тэмдэг нь энэ мөрийг ялгаж байгаа тул icon хэрэггүй:
                    бүх шошго нэг зүүн ирмэгээс эхэлсэн багана илүү тайван. */}
                <SummaryRow
                  label="Хүргэлт"
                  value={
                    !hasAddress
                      ? "Хаягаас хамаарна"
                      : zoneBlocked
                        ? "хүргэлтгүй"
                        : `+${formatPrice(shippingFee)}`
                  }
                />
              </div>
            </CardContent>

            {/* Дүн + товч — десктоп дээр гүйдэггүй доод хэсэг. */}
            <div className="space-y-3 px-5 pb-5 lg:shrink-0">
              <div className="gold-rule" />
              {/* Хаяг гарч ирэх хүртэл энэ тоо нь эцсийн дүн БИШ — шошго нь
                    түүнийг шууд хэлнэ, эс тэгвээс «Нийт төлөх» гэж уншсан дүн
                    дараа нь өсөх нь амласнаа зөрчсөнтэй адил. */}
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-medium">
                  {hasAddress ? "Нийт төлөх дүн" : "Хүргэлтгүй дүн"}
                </span>
                <span className="text-2xl font-semibold tabular-nums">
                  {formatPrice(shownTotal)}
                </span>
              </div>
              {!hasAddress && (
                <p className="text-muted-foreground text-xs">
                  Хаягаа оруулмагц хүргэлтийн төлбөр нэмэгдэж, эцсийн дүн гарна.
                </p>
              )}

              {needsConsent && (
                <UsedGoodsConsent
                  items={extras
                    .filter((e) => e.requiresConsent === true)
                    .map(usedGoodsItemLabel)}
                  checked={usedConsent}
                  error={consentError}
                  onChange={(v) => {
                    setUsedConsent(v);
                    if (v) setConsentError(false);
                  }}
                />
              )}

              {/* `role="alert"` — эс тэгвээс захиалга татгалзсаныг дэлгэц
                    уншигч хэрэглэгч огт мэдэхгүй өнгөрнө (WCAG 4.1.3). */}
              {serverError && (
                <p
                  ref={serverErrorRef}
                  role="alert"
                  tabIndex={-1}
                  className="bg-destructive/10 text-destructive scroll-mt-24 rounded-xl px-3 py-2.5 text-sm"
                >
                  {serverError}
                </p>
              )}
              {serverQuote && (
                <dl
                  aria-label="Шинэ дүн"
                  className="bg-secondary space-y-1.5 rounded-xl px-3 py-2.5 text-sm"
                >
                  <QuoteRow
                    label="Барааны дүн"
                    value={serverQuote.totals.subtotal}
                  />
                  {serverQuote.totals.discount > 0 && (
                    <QuoteRow
                      label="Купон"
                      value={-serverQuote.totals.discount}
                    />
                  )}
                  {serverQuote.totals.loyaltyUsed > 0 && (
                    <QuoteRow
                      label="V point"
                      value={-serverQuote.totals.loyaltyUsed}
                    />
                  )}
                  {packagingFee > 0 && (
                    <QuoteRow
                      label={packaging?.name || "Бэлгийн боолт"}
                      value={packagingFee}
                    />
                  )}
                  <QuoteRow
                    label="Хүргэлт"
                    value={serverQuote.totals.shippingFee}
                  />
                  <QuoteRow
                    label="Нийт"
                    value={serverQuote.totals.total + packagingFee}
                    strong
                  />
                </dl>
              )}
              {extraIssue && (
                <div className="flex flex-wrap gap-2">
                  {!extraIssue.sold && extraIssue.available > 0 && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        useCart
                          .getState()
                          .setExtraQty(
                            extraIssue.key,
                            extraIssue.available,
                            extraIssue.available,
                          );
                        setExtraIssue(null);
                        setServerError(null);
                      }}
                    >
                      {extraIssue.available} болгох
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      useCart.getState().removeExtra(extraIssue.key);
                      setExtraIssue(null);
                      setServerError(null);
                    }}
                  >
                    {extraIssue.name} — хасах
                  </Button>
                </div>
              )}

              {/* Товч нь захиалгыг БАТАЛГААЖУУЛДАГГҮЙ — төлөгдөөгүй захиалга
                    үүсгээд QPay рүү дамжуулна. «Захиалга баталгаажуулах» гэдэг нь
                    эндээс бүх зүйл дуусна гэсэн амлалт өгч байсан. */}
              {/* Утсан дээр энэ товчийг наалдсан зурвас орлоно — хоёулаа зэрэг
                    харагдвал нэг дэлгэц дээр ижил хоёр CTA болно. */}
              <LoadingButton
                loading={submitting}
                type="submit"
                size="lg"
                className="bg-cta text-cta-foreground hover:bg-cta/90 hidden w-full lg:inline-flex"
                disabled={zoneBlocked}
              >
                {zoneBlocked
                  ? "Энэ хаяг руу хүргэлт хийхгүй"
                  : // Дүн нь хаяг тодорсны дараа л эцсийнх — түүнээс
                    // өмнө товч дээр тоо амлахгүй.
                    serverQuote
                    ? "Шинэ дүнгээр захиалах"
                    : "Төлбөрийн хуудас руу шилжих"}
              </LoadingButton>
              {/* Хоёрдогч үйлдэл — утсан дээр «Төлбөр төлөх» наалдсан зурваст
                  байх тул картын цорын ганц том товч болж, төлбөрийн товч мэт
                  уншигддаг байв. Ghost нь товч шиг харагдахаа больсон тул
                  secondary, гэхдээ lg биш — төлбөрийн CTA-гаас намхан. */}
              <LoadingButton
                type="button"
                variant="secondary"
                className="w-full gap-2 text-sm"
                loading={savingForLater}
                disabled={submitting}
                onClick={saveForLater}
              >
                <Bookmark className="size-4" />
                Дараа захиалахаар хадгалах
              </LoadingButton>
              {resumedSavedId && (
                <Button
                  type="button"
                  variant="ghost"
                  size="lg"
                  className="text-muted-foreground hover:text-destructive w-full gap-2"
                  disabled={submitting || savingForLater}
                  onClick={deleteResumedSaved}
                >
                  <Trash2 className="size-4" />
                  Устгах
                </Button>
              )}
              {/* Төлбөрийн товчийн дэргэд л утга учиртай — утсан дээр тэр нь
                  наалдсан зурваст тул энд «хадгалах»-тай холбоотой мэт. */}
              <p className="text-muted-foreground hidden items-center justify-center gap-1.5 text-center text-xs lg:flex">
                <ShieldCheck className="size-3.5" />
                Аюулгүй төлбөр · QPay
              </p>
            </div>
          </Card>
        </div>

        {/* Утасны наалдсан төлбөрийн зурвас.
            Тойм нь `lg:sticky` — десктоп дээр л. Утсан дээр дүн ба цорын ганц
            товч нь ~1900px хуудасны ёроолд байсан тул хэрэглэгч шийдэж буй
            тоогоо форм бөглөх бүх хугацаанд харахгүй байв. Доод цэсний ДЭЭР
            давхарлахгүй, түүний оронд суух тул (`useClaimBottomBar`) хэлбэрээ ч
            түүнээс авна: хөвөгч капсул + Glass Trio. */}
        {showPayBar && (
          <div
            data-pay-bar
            className="bottom-float pointer-events-none fixed inset-x-4 z-40 flex justify-center lg:hidden"
          >
            <div className="bg-secondary/85 shadow-lift pointer-events-auto flex w-full items-center gap-3 rounded-full py-2 pr-2 pl-4 backdrop-blur">
              <div className="min-w-0 flex-1">
                <p className="text-muted-foreground truncate text-[11px]">
                  {hasAddress ? "Нийт төлөх дүн" : "Хүргэлтгүй дүн"}
                </p>
                <p className="text-base/tight font-semibold tabular-nums">
                  {formatPrice(shownTotal)}
                </p>
              </div>
              <LoadingButton
                loading={submitting}
                type="submit"
                disabled={zoneBlocked}
                className="bg-cta text-cta-foreground hover:bg-cta/90 shrink-0 rounded-full"
              >
                {zoneBlocked
                  ? "Хүргэлтгүй"
                  : serverQuote
                    ? "Шинэ дүнгээр захиалах"
                    : "Төлбөр төлөх"}
              </LoadingButton>
            </div>
          </div>
        )}
      </form>

      {/* Шинэ хаяг — popup. Хуудсан дээр форм нээхээ больсон. */}
      <AddressDialog
        open={addressOpen}
        onOpenChange={setAddressOpen}
        initial={addressSeed ?? undefined}
        submitLabel="Хаяг хэрэглэх"
        onSave={applyDraft}
      />

      {/* Зочны санамж: бүртгүүлэх рүү урих. Алдагдал («V point байхгүй»)
          биш, энэ захиалгаас авах бодит дүнг гарчиг болгоно — «1%» гэхээс
          хамаагүй ойлгомжтой. Гол (хар) товч нь БҮРТГҮҮЛЭХ; зочноор
          үргэлжлүүлэх нь ижил хэмжээтэй тул хаагдаагүй, нуугдаагүй. Бүртгэл,
          нэвтрэлт хоёулаа ноорогоо хадгалаад `?next=/checkout`-оор буцдаг
          тул «бөглөсөн мэдээлэл устахгүй» гэдэг нь үнэн. Хүрдний мөр туг
          (`lucky_wheel`)-тай. Дэлгүүрт border харагддаггүй (design.md §6) тул
          хоёрдогч товч нь `secondary` дэвсгэртэй. */}
      <ResponsiveDialog
        open={showGuestWarning}
        onOpenChange={setShowGuestWarning}
        title="Бүртгүүлээд оноогоо аваарай"
      >
        {/* `description` зөвхөн текст авдаг — оноо, ₮-ийг тод болгохын тулд
            DialogDescription-ий ижил загвараар энд. */}
        <p className="text-muted-foreground text-sm">
          {pointsEarned > 0 ? (
            <>
              Энэ захиалгаас{" "}
              <strong className="text-foreground tabular-nums">
                {formatNumber(pointsEarned)} V point
              </strong>{" "}
              цуглуулж, дараагийн захиалгадаа{" "}
              <strong className="text-foreground tabular-nums">
                {formatPrice(
                  Math.floor(pointsEarned * loyaltyRules.redeemRate),
                )}
              </strong>
              -ийн хөнгөлөлт болгон ашиглаарай.
            </>
          ) : (
            "Захиалга бүрээсээ V point цуглуулж, дараагийн захиалгадаа хөнгөлөлт болгон ашиглаарай."
          )}
        </p>
        <div className="space-y-2.5 text-sm">
          <p className="text-muted-foreground text-xs font-medium">
            Бүртгэлтэй бол
          </p>
          <ul className="space-y-2.5">
            <li className="flex items-center gap-3">
              <Package className="text-gold-strong size-5 shrink-0" />
              Захиалгынхаа төлөвийг харж, дараагийн удаа хаягаа дахин бичихгүй.
            </li>
            {wheelOn && (
              <li className="flex items-center gap-3">
                <Gift className="text-gold-strong size-5 shrink-0" />
                Азын хүрдийг өдөр бүр үнэгүй эргүүлж, бэлэг хожих боломжтой.
              </li>
            )}
          </ul>
        </div>
        {/* Ногоон тэмдэглэл: дэлгүүрт `border` бүгд transparent (globals.css)
            тул хүрээ нь `ring` (box-shadow). Өнгө `done` — монохром
            палитрын «болсон/аюулгүй» гэсэн цорын ганц ногоон. */}
        <p className="bg-done/10 ring-done/50 flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-sm ring-1 ring-inset">
          <CheckCircle2 className="text-done mt-0.5 size-4 shrink-0" />
          <span>
            Бөглөсөн мэдээлэл тань устахгүй — бүртгүүлсний дараа яг энэ
            хуудсандаа буцаж ирээд захиалгаа үргэлжлүүлнэ.
          </span>
        </p>
        <div className="flex flex-col gap-2">
          {/* `cta` — төлбөрийн товчтой нэг өнгө. `primary` нь dark mode-д
              `secondary`-тай бараг ижил саарал болж, гол товч ялгардаггүй. */}
          <Button
            asChild
            size="lg"
            className="bg-cta text-cta-foreground hover:bg-cta/90"
          >
            <Link href={REGISTER_HREF} onClick={keepDraft}>
              Бүртгүүлээд үргэлжлүүлэх
            </Link>
          </Button>
          <Button
            variant="secondary"
            size="lg"
            onClick={() => {
              guestWarned.current = true;
              setShowGuestWarning(false);
              handleSubmit(onSubmit, onInvalid)();
            }}
          >
            Зочноор үргэлжлүүлэх
          </Button>
          <p className="text-muted-foreground mt-1 text-center text-sm">
            Бүртгэлтэй юу?{" "}
            <Link
              href={LOGIN_HREF}
              onClick={keepDraft}
              className="text-foreground font-medium underline underline-offset-4"
            >
              Нэвтрэх
            </Link>
          </p>
        </div>
      </ResponsiveDialog>

      {/* Бэлгээ сонгоогүй — хаалт биш сануулга. Гол товч нь буцаж очиж
          сонгох; үргэлжлүүлэх нь хоёрдогч боловч ил байна, учир нь үнэгүй
          дээжийн төлөө хэн нэгний худалдан авалтыг барих ёсгүй. */}
      <ResponsiveDialog
        open={showGiftWarning}
        onOpenChange={setShowGiftWarning}
        title={`Сонгоогүй ${giftRemaining} бэлэг байна`}
        description={
          giftIds.length > 0
            ? `Та ${giftAllowance} үнэгүй 1мл дээж сонгох эрхтэй бөгөөд ${giftIds.length}-г нь сонгосон байна. Одоо сонгохгүй бол үлдсэн ${giftRemaining} нь энэ захиалгад орохгүй.`
            : `Энэ захиалгад ${giftAllowance} үнэгүй 1мл дээж дагалдана. Одоо сонгоогүй бол энэ захиалгад дээж орохгүй.`
        }
      >
        <div className="flex flex-col gap-2">
          <Button
            size="lg"
            onClick={() => {
              setShowGiftWarning(false);
              window.setTimeout(goToGifts, DIALOG_CLOSE_MS);
            }}
          >
            Дээжээ сонгох
          </Button>
          <Button
            variant="secondary"
            size="lg"
            onClick={() => {
              giftWarned.current = true;
              setShowGiftWarning(false);
              handleSubmit(onSubmit, onInvalid)();
            }}
          >
            {giftIds.length > 0
              ? "Ингээд үргэлжлүүлэх"
              : "Дээжгүй үргэлжлүүлэх"}
          </Button>
        </div>
      </ResponsiveDialog>
    </div>
  );
}

/**
 * Захиалгын тоймын нэг мөр. Мөнгөн баганыг `tabular-nums`-аар түгжсэн нь
 * дараалсан дүнгүүдийн орон нь босоогоор эгнэх цорын ганц арга.
 */
/** Серверийн шинэ дүнгийн мөр — хасагдах нь «−». */
function QuoteRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: number;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={strong ? "font-medium" : "text-muted-foreground"}>
        {label}
      </dt>
      <dd className={`tabular-nums ${strong ? "font-semibold" : ""}`}>
        {value < 0 ? `−${formatPrice(-value)}` : formatPrice(value)}
      </dd>
    </div>
  );
}

function SummaryRow({
  label,
  value,
  credit,
  strong,
}: {
  label: string;
  value: string;
  /** Хасагдаж буй мөр (купон, оноо) — өнгөөр нь ялгана. */
  credit?: boolean;
  /** Завсрын дүн (хямдарсан үнэ) — хасалтуудын доор тодруулж уншуулна. */
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span
        className={`min-w-0 truncate ${strong ? "text-foreground font-medium" : "text-muted-foreground"}`}
      >
        {label}
      </span>
      <span
        className={`shrink-0 tabular-nums ${credit ? "text-success" : ""} ${strong ? "font-medium" : ""}`}
      >
        {value}
      </span>
    </div>
  );
}

/** `«A 10ml», «B 5ml»` — хасагдсан мөрүүдийн нэрс. */
function quoteList(labels: string[]): string {
  return labels.map((l) => `«${l}»`).join(", ");
}

/** Хоосон шил, үлдэгдэлтэй шилний зөвшөөрөл (§18.5) — товчны дээр. */
function UsedGoodsConsent({
  items,
  checked,
  error,
  onChange,
}: {
  /** Хэрэглэсэн бараа нэрээр — холимог сагсанд аль нь болохыг тодруулна. */
  items: string[];
  checked: boolean;
  error: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div
      id="used-goods-consent"
      className={cn(
        "bg-secondary scroll-mt-24 space-y-2.5 rounded-xl px-3 py-2.5 text-sm",
        error && "ring-destructive ring-2",
      )}
    >
      {items.length > 0 && (
        <div className="text-xs/relaxed">
          <p className="font-medium">Дараах бараанд хамаарна:</p>
          <ul className="text-muted-foreground">
            {items.map((label, i) => (
              <li key={i}>{label}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-muted-foreground text-xs/relaxed">
        {usedGoodsConsentText(items.length)}
      </p>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 font-medium">
        {/* Саарал хайрцаг дотор өгөгдмөл checkbox (bg-secondary) уусч,
            сонгоогүй үед харагддаггүй байв — цайвар дэвсгэр + тод хүрээ. */}
        <Checkbox
          checked={checked}
          onCheckedChange={(v) => onChange(v === true)}
          aria-invalid={error || undefined}
          className="bg-background size-5 rounded-[5px] [--input-edge:var(--muted-foreground)] data-[state=checked]:[--input-edge:transparent]"
        />
        {USED_GOODS_CONSENT_LABEL}
      </label>
      {error && (
        <p role="alert" className="text-destructive text-xs">
          Захиалахын өмнө нөхцөлийг зөвшөөрнө үү.
        </p>
      )}
    </div>
  );
}
