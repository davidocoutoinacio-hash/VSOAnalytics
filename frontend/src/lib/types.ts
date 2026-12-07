export interface TierConfig {
  id: number;
  indicator_id: number;
  tier_index: number;
  label: string;
  color_hex: string;
  icon_key: string | null;
  icon_circle_url: string | null;
  icon_bold_url: string | null;
  hit_min: number;
  hit_max: number;
  earn_rate: number;
  active: boolean;
}

export interface DayEntry {
  date: string;
  result: {
    resultFormated: string;
    goalFormated: string;
    hit: number;
    result: number;
    goal: number;
  };
  earned: number;
  maxToEarn: number;
  groupIndex: number | null;
}

export interface IndicatorFull {
  indicator: { _id: number; name: string };
  result: {
    resultFormated: string;
    goalFormated: string;
    hit: number;
    result: number;
    goal: number;
  };
  earned: number;
  maxToEarn: number;
  groupIndex: number | null;
  lastDate: string;
  days?: DayEntry[];
}

export interface MonthlyResponse {
  data: { results: IndicatorFull[] };
  _cached: boolean;
}

export interface AttributeOption {
  id: string;
  name: string;
  value: string;
}

export interface StatusResponse {
  name: string;
  avatar_url: string | null;
  tenant_name: string;
  tenant_slug: string;
  coins_indicator_id: number | null;
  closing_day: number;
  timezone: string;
  primary_color: string;
  accent_color: string;
  logo_url: string | null;
  cycle_start: string;
  cycle_end: string;
}

export interface TenantConfig {
  id: string;
  slug: string;
  name: string;
  custom_domain: string | null;
  closing_day: number;
  timezone: string;
  locale: string;
  coins_indicator_id: number | null;
  logo_url: string | null;
  primary_color: string;
  accent_color: string;
  assistant_name: string;
  persona_blurb: string | null;
}

export interface IndicatorConfig {
  id: number;
  name: string;
  description: string | null;
  format: number;
  decimal_places: number;
  compound: boolean;
  normalization_strategy: string;
  factor_f0: number | null;
  factor_f1: number | null;
  factor_f2: number | null;
  factor_f3: number | null;
  max_coins: number;
  sort_order: number;
  visible_home: boolean;
  active: boolean;
}

export interface HierarchyLevel {
  id: number;
  name: string;
  weight: number;
}

export interface AttributeType {
  id: number;
  name: string;
  is_primary: boolean;
}

export interface AttributeValueConfig {
  id: string;
  attribute_id: number;
  name: string;
  value: string;
  active: boolean;
}

export interface Employee {
  id: string;
  email: string;
  name: string;
  nickname: string | null;
  identification: string | null;
  role: string;
  active: boolean;
}

export interface AuditEntry {
  id: number;
  user_id: string | null;
  action: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface IngestionBatchConfig {
  id: string;
  filename: string | null;
  row_count: number;
  success_count: number;
  error_count: number;
  status: string;
  error_log: { errors: { line?: number; row?: number; error: string }[] } | null;
  created_at: string;
}

export interface ApiKeyConfig {
  id: string;
  name: string;
  key_prefix: string;
  active: boolean;
  last_used_at: string | null;
  created_at: string;
}

export interface ProfileData {
  name: string;
  nickname: string | null;
  email: string;
  birthday: string | null;
  bio: string | null;
  avatar_url: string | null;
  angel_friend_opt_out: boolean;
}

export interface WalletBalance {
  balance: number;
}

export interface LedgerEntry {
  date: string;
  description: string;
  amount: number;
}

export interface LedgerData {
  saldo_inicial: number;
  entries: LedgerEntry[];
  saldo_disponivel: number;
}

export interface Product {
  id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  price_coins: number;
  product_type: string;
  stock: number | null;
  featured: boolean;
  is_favorite: boolean;
  active?: boolean;
}

export interface AdminProductData {
  id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  price_coins: number;
  product_type: string;
  stock: number | null;
  featured: boolean;
  active: boolean;
}

export interface OrderItemData {
  product_name: string;
  price_coins: number;
  quantity: number;
}

export interface OrderData {
  id: string;
  status: string;
  total_coins: number;
  created_at: string;
  completed_at: string | null;
  items: OrderItemData[];
}

export interface NotificationData {
  id: string;
  category: string;
  title: string;
  message: string;
  read: boolean;
  created_at: string;
}

export interface TipData {
  id: number;
  title: string;
  content: string;
  indicator_id: number | null;
  indicator_name: string | null;
  created_by_name: string;
  created_at: string;
}

export interface GuideItemData {
  id: number;
  title: string;
  category: string;
  content: string;
  created_at: string;
}

export interface ChatMessage {
  id: number;
  sender_user_id: string;
  is_mine: boolean;
  body: string;
  created_at: string;
}

export interface AssistantSessionData {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface AssistantMessageData {
  id: string;
  sender_type: "user" | "ai";
  content: string;
  macros: string[];
  rating: "positive" | "negative" | null;
  created_at: string;
}

export interface AssistantBrandingData {
  assistant_name: string;
  persona_blurb: string | null;
  logo_url: string | null;
  primary_color: string;
  accent_color: string;
}

export interface ArticleSearchResultData {
  id: string;
  titulo: string;
  resumo: string;
  excerpt: string;
  content: string;
  canal: string;
  categoria: string;
  subcategoria: string | null;
  macro_principal: string | null;
  macros: string[];
  palavras_chave: string[];
  score: number;
}

export interface ArticleFacetValue {
  value: string;
  count: number;
}

export interface ArticleSearchResponseData {
  query: string;
  total_indexed: number;
  total_filtered: number;
  facets: { canais: ArticleFacetValue[]; categorias: ArticleFacetValue[]; subcategorias: ArticleFacetValue[] };
  results: ArticleSearchResultData[];
}

export interface KnowledgeArticleData {
  id: string;
  canal: string;
  categoria: string;
  subcategoria: string | null;
  titulo: string;
  resumo: string | null;
  orientacao_cliente: string | null;
  orientacoes_internas: string | null;
  macro_principal: string | null;
  macros: string[];
  registro_atendimento: string | null;
  titulo_atendimento: string | null;
  observacao_adicional: string | null;
  palavras_chave: string[];
  condicoes_necessarias: string[];
  perguntas_de_triagem: string[];
  status: "draft" | "published";
  created_at: string;
  updated_at: string;
}

export interface ConversationData {
  id: string;
  counterpart_name: string;
  messages: ChatMessage[];
}

export interface TeamTierInfo {
  tier_index: number | null;
  label: string | null;
  color_hex: string | null;
}

export interface TeamTreeNode {
  id: string;
  name: string;
  avatar_url: string | null;
  hierarchy_level_name: string | null;
  tier: TeamTierInfo | null;
  result_formated: string | null;
  goal_formated: string | null;
  children: TeamTreeNode[];
}

export interface TeamTreeResponse {
  indicator_id: number | null;
  year: number;
  month: number;
  cycle_start: string;
  cycle_end: string;
  root: TeamTreeNode | null;
}

export interface TeamIndicatorEntry {
  indicator: { _id: number; name: string };
  result: { resultFormated: string; goalFormated: string; hit: number; result: number; goal: number };
  earned: number;
  maxToEarn: number;
  groupIndex: number | null;
  tier_label: string | null;
  tier_color_hex: string | null;
}

export interface TeamResultsMember {
  user_id: string;
  name: string;
  avatar_url: string | null;
  indicators: TeamIndicatorEntry[];
}

export interface TeamResultsResponse {
  year: number;
  month: number;
  cycle_start: string;
  cycle_end: string;
  indicators: { id: number; name: string }[];
  members: TeamResultsMember[];
}

export interface TeamMemberResponse extends MonthlyResponse {
  member: { id: string; name: string; avatar_url: string | null };
}

export interface ManagerOption {
  id: string;
  name: string;
}

export interface TeamNoteData {
  id: string;
  employee_id: string;
  author_id: string;
  author_name: string;
  reference_year: number;
  reference_month: number;
  body: string;
  created_at: string;
}
