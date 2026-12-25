export interface AccountCatalogEntry {
  name: string;
  display: string;
  aliases: string;
}

export interface AccountCatalogGroup {
  category: string;
  items: AccountCatalogEntry[];
}

export const ACCOUNT_GROUPS: readonly AccountCatalogGroup[] = [
  {
    category: "CASH",
    items: [
      { name: "Cash in hand", display: "Cash in hand", aliases: "cash in hand physical cash pocket cash" },
      { name: "Coins & loose change", display: "Coins & loose change", aliases: "coins loose change pocket change" },
      { name: "Safe deposit box", display: "Safe deposit box", aliases: "safe deposit box deposit box vault" },
    ],
  },
  {
    category: "E-WALLETS",
    items: [
      { name: "GCash", display: "GCash", aliases: "gcash g cash mynt globe" },
      { name: "Maya", display: "Maya", aliases: "maya paymaya maya wallet" },
      { name: "Coins.ph", display: "Coins.ph", aliases: "coins coins ph coinsph" },
      { name: "GrabPay", display: "GrabPay", aliases: "grabpay grab pay" },
      { name: "ShopeePay", display: "ShopeePay", aliases: "shopeepay shopee pay" },
      { name: "DANA", display: "DANA", aliases: "dana dana indonesia" },
      { name: "OVO", display: "OVO", aliases: "ovo ovo indonesia" },
      { name: "GoPay", display: "GoPay", aliases: "gopay go pay gopay indonesia" },
      { name: "MoMo", display: "MoMo", aliases: "momo momo vietnam" },
      { name: "TrueMoney", display: "TrueMoney", aliases: "truemoney true money truemoney wallet" },
      { name: "Boost", display: "Boost", aliases: "boost boost wallet" },
      { name: "Touch 'n Go eWallet", display: "Touch 'n Go eWallet", aliases: "tng touch n go ewallet tng ewallet" },
      { name: "WeChat Pay", display: "WeChat Pay", aliases: "wechat wechat pay we chat pay" },
      { name: "Alipay", display: "Alipay", aliases: "alipay ali pay" },
      { name: "PayPal", display: "PayPal", aliases: "paypal pay pal" },
      { name: "Venmo", display: "Venmo", aliases: "venmo" },
      { name: "Cash App", display: "Cash App", aliases: "cash app cashapp" },
      { name: "Apple Pay", display: "Apple Pay", aliases: "apple pay applepay" },
      { name: "Google Pay", display: "Google Pay", aliases: "google pay gpay googlepay" },
      { name: "Samsung Pay", display: "Samsung Pay", aliases: "samsung pay samsungpay" },
    ],
  },
  {
    category: "DIGITAL BANKS",
    items: [
      { name: "MariBank Philippines (formerly SeaBank)", display: "MariBank", aliases: "maribank maribank philippines formerly seabank seabank" },
      { name: "Maya Bank", display: "Maya Bank", aliases: "maya bank maya paymaya" },
      { name: "Overseas Filipino Bank (OFBank)", display: "OFBank", aliases: "ofbank overseas filipino bank ofbank" },
      { name: "GoTyme Bank", display: "GoTyme Bank", aliases: "gotyme gotyme bank tymebank" },
      { name: "Tonik Digital Bank", display: "Tonik Digital Bank", aliases: "tonik tonik digital bank tonikbank" },
      { name: "UnionDigital Bank", display: "UnionDigital Bank", aliases: "uniondigital union digital bank uniondigitalbank" },
      { name: "UNO Digital Bank", display: "UNO Digital Bank", aliases: "uno uno digital bank unobank" },
    ],
  },
  {
    category: "UNIVERSAL & COMMERCIAL BANKS",
    items: [
      { name: "Al-Amanah Islamic Bank", display: "AUB", aliases: "aub al amanah alamanah islamic bank" },
      { name: "ANZ", display: "ANZ", aliases: "anz australia new zealand" },
      { name: "Bangkok Bank", display: "Bangkok Bank", aliases: "bangkok bank bangkokbank" },
      { name: "Bank of America", display: "Bank of America", aliases: "bank of america bofa" },
      { name: "Bank of China", display: "Bank of China", aliases: "bank of china boc china bank" },
      { name: "Bank of Commerce", display: "Bank of Commerce", aliases: "bank of commerce bocom" },
      { name: "BDO Private Bank", display: "BDO Private Bank", aliases: "bdo private bank bdo private" },
      { name: "BDO Unibank", display: "BDO", aliases: "bdo bdo unibank banco de oro" },
      { name: "Bank of the Philippine Islands (BPI)", display: "BPI", aliases: "bpi bank of the philippine islands" },
      { name: "Cathay United Bank", display: "Cathay United Bank", aliases: "cathay cathay united bank cathay bank" },
      { name: "Chang Hwa Commercial Bank", display: "Chang Hwa Commercial Bank", aliases: "chang hwa changhwa commercial bank" },
      { name: "Chinabank", display: "Chinabank", aliases: "chinabank chinabank cbc china banking corporation" },
      { name: "CIMB Bank Philippines", display: "CIMB", aliases: "cimb cimb bank philippines cimb philippines" },
      { name: "Citibank", display: "Citibank", aliases: "citibank citi citibank philippines" },
      { name: "CTBC Bank", display: "CTBC", aliases: "ctbc ctbc bank china trust commercial bank" },
      { name: "Deutsche Bank", display: "Deutsche Bank", aliases: "deutsche bank deutsche" },
      { name: "Development Bank of the Philippines (DBP)", display: "DBP", aliases: "dbp development bank development bank of the philippines" },
      { name: "EastWest Bank", display: "EastWest Bank", aliases: "eastwest east west bank ewb" },
      { name: "First Commercial Bank", display: "First Commercial Bank", aliases: "first commercial bank fcb" },
      { name: "HSBC", display: "HSBC", aliases: "hsbc hongkong shanghai banking hong kong shanghai" },
      { name: "Hua Nan Commercial Bank", display: "Hua Nan Commercial Bank", aliases: "hua nan huanan commercial bank" },
      { name: "Industrial and Commercial Bank of China (ICBC)", display: "ICBC", aliases: "icbc industrial commercial bank of china china icbc" },
      { name: "Industrial Bank of Korea", display: "Industrial Bank of Korea", aliases: "industrial bank of korea ibk" },
      { name: "ING Bank", display: "ING Bank", aliases: "ing ing bank" },
      { name: "JPMorgan Chase", display: "JPMorgan Chase", aliases: "jpmorgan jpmorgan chase chase jp morgan" },
      { name: "KEB Hana Bank", display: "KEB Hana Bank", aliases: "keb hana kebhana hana bank" },
      { name: "Land Bank of the Philippines (LandBank)", display: "LandBank", aliases: "lbp landbank land bank land bank of the philippines" },
      { name: "Maybank", display: "Maybank", aliases: "maybank maybank philippines maybank" },
      { name: "Mega International", display: "Mega International", aliases: "mega international mega" },
      { name: "Metrobank", display: "Metrobank", aliases: "mbtc metrobank metropolitan bank" },
      { name: "Mizuho Bank", display: "Mizuho Bank", aliases: "mizuho mizuho bank" },
      { name: "MUFG Bank", display: "MUFG Bank", aliases: "mufg mufg bank mitsubishi ufj" },
      { name: "Philippine Bank of Communications (PBCOM)", display: "PBCOM", aliases: "pbcom philippine bank of communications" },
      { name: "Philippine National Bank (PNB)", display: "PNB", aliases: "pnb philippine national bank" },
      { name: "Philtrust Bank", display: "Philtrust Bank", aliases: "philtrust phil trust" },
      { name: "Philippine Veterans Bank", display: "Philippine Veterans Bank", aliases: "philippine veterans bank pvb" },
      { name: "Rizal Commercial Banking Corporation (RCBC)", display: "RCBC", aliases: "rcbc rizal commercial banking" },
      { name: "Security Bank", display: "Security Bank", aliases: "security bank sbc" },
      { name: "Shinhan Bank", display: "Shinhan Bank", aliases: "shinhan shinhan bank" },
      { name: "Standard Chartered", display: "Standard Chartered", aliases: "standard chartered stan chart" },
      { name: "Sumitomo Mitsui Banking Corp. (SMBC)", display: "SMBC", aliases: "smbc sumitomo mitsui banking" },
      { name: "UnionBank", display: "UnionBank", aliases: "ub ubp unionbank union bank" },
      { name: "United Overseas Bank (UOB)", display: "UOB", aliases: "uob united overseas bank" },
    ],
  },
  {
    category: "THRIFT & SAVINGS BANKS",
    items: [
      { name: "Bank of Makati", display: "Bank of Makati", aliases: "bank of makati bom" },
      { name: "BPI Direct BanKo", display: "BPI Direct BanKo", aliases: "bpi direct banko direct banko" },
      { name: "CARD SME Bank", display: "CARD SME Bank", aliases: "card card sme bank card bank" },
      { name: "Cebuana Lhuillier Bank", display: "Cebuana Lhuillier Bank", aliases: "cebuana cebuana lhuillier cebuana bank" },
      { name: "Dumaguete City Development Bank", display: "Dumaguete City Development Bank", aliases: "dumaguete dumaguete city development bank dcdb" },
      { name: "Equicom Savings Bank", display: "Equicom Savings Bank", aliases: "equicom equicom savings" },
      { name: "Luzon Development Bank", display: "Luzon Development Bank", aliases: "luzon luzon development bank ldb" },
      { name: "Malayan Savings Bank", display: "Malayan Savings Bank", aliases: "malayan malayan savings" },
      { name: "Philippine Business Bank (PBB)", display: "PBB", aliases: "pbb philippine business bank" },
      { name: "Philippine Savings Bank (PSBank)", display: "PSBank", aliases: "psbank philippine savings bank" },
    ],
  },
  {
    category: "RURAL & COOPERATIVE BANKS",
    items: [
      { name: "EastWest Rural Bank (Komo)", display: "Komo", aliases: "komo eastwest rural rural bank komos" },
      { name: "Fidelity Bank (FICO Bank)", display: "FICO Bank", aliases: "fico fico bank fidelity bank isabela" },
      { name: "One Network Bank", display: "One Network Bank", aliases: "one network one network bank onb" },
      { name: "Sterling Bank of Asia", display: "Sterling Bank of Asia", aliases: "sterling sterling bank of asia sba" },
      { name: "Sun Savings Bank", display: "Sun Savings Bank", aliases: "sun savings sun savings bank ssb" },
    ],
  },
];

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function itemMatches(item: AccountCatalogEntry, query: string): boolean {
  const q = normalize(query);
  return (
    normalize(item.name).includes(q) ||
    normalize(item.display).includes(q) ||
    normalize(item.aliases).includes(q)
  );
}

export function filterAccountGroups(query: string): AccountCatalogGroup[] {
  const q = normalize(query);
  if (!q) {
    return ACCOUNT_GROUPS.map((group) => ({ ...group, items: [...group.items] }));
  }
  return ACCOUNT_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => itemMatches(item, q)),
  })).filter((group) => group.items.length > 0);
}

export function hasExactAccountMatch(query: string): boolean {
  const q = normalize(query);
  if (!q) return false;
  return ACCOUNT_GROUPS.some((group) =>
    group.items.some((item) => normalize(item.name) === q || normalize(item.display) === q)
  );
}
