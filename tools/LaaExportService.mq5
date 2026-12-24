//+------------------------------------------------------------------+
//| LaaExportService: Market Watch дээрх хэрэгслийн түүхийг CSV болгоно |
//| Үйлчилгээ (service) тул график солих, хаахад зогсохгүй.           |
//| Зөвхөн ханш уншина. Арилжааны ямар ч команд байхгүй.              |
//+------------------------------------------------------------------+
#property service
#property strict
input int    MaxBars = 50000;             // Нэг хугацаанд хамгийн ихдээ хэдэн лаа авах
input string Extra   = "XAUUSD,XAGUSD";   // Market Watch-д байхгүй бол нэмэх хэрэгсэл

// Гаргах хугацаанууд ба файлын нэрд орох товчлол
ENUM_TIMEFRAMES TF[] = {PERIOD_M15, PERIOD_H1, PERIOD_H4, PERIOD_D1};
string          TN[] = {"M15", "H1", "H4", "D1"};
string          DIR;                      // гаралтын хавтас: сервер бүр тусдаа

// Нэг хэрэгсэл, нэг хугацааны түүхийг файлд бичээд лааны тоог буцаана. -1 = дундаас нь зогсоосон
int ExportOne(string sym, ENUM_TIMEFRAMES tf, string tn)
{
   MqlRates r[];
   ArraySetAsSeries(r, false);                        // хуучнаас шинэ рүү эрэмбэлнэ
   int n = 0;
   // Серверээс түүх татагдаж дуустал хэд хэдэн удаа оролдоно
   for(int a = 0; a < 40 && !IsStopped(); a++)
   {
      int m = CopyRates(sym, tf, 1, MaxBars, r);      // 1 = хаагдаагүй сүүлийн лааг оруулахгүй
      if(m > 0 && m == n) break;                      // тоо өсөхөө больсон: бүрэн татагдсан
      if(m > n) n = m;
      Sleep(500);
   }
   if(IsStopped()) return -1;
   n = CopyRates(sym, tf, 1, MaxBars, r);
   if(n < 60) return 0;
   // Файлын нэрэнд зөвхөн үсэг, тоо үлдээнэ
   string safe = sym;
   StringReplace(safe, ".", "_"); StringReplace(safe, "#", ""); StringReplace(safe, "/", "");
   int h = FileOpen(DIR + safe + "_" + tn + ".csv", FILE_WRITE | FILE_TXT | FILE_ANSI);
   if(h == INVALID_HANDLE) return 0;
   int dg = (int)SymbolInfoInteger(sym, SYMBOL_DIGITS);
   FileWriteString(h, "date,time,open,high,low,close,volume\n");
   for(int i = 0; i < n; i++)
      FileWriteString(h, TimeToString(r[i].time, TIME_DATE) + "," + TimeToString(r[i].time, TIME_MINUTES) + ","
         + DoubleToString(r[i].open, dg) + "," + DoubleToString(r[i].high, dg) + "," + DoubleToString(r[i].low, dg) + ","
         + DoubleToString(r[i].close, dg) + "," + IntegerToString(r[i].tick_volume) + "\n");
   FileClose(h);
   return n;
}

// Явцын файлд нэг мөр нэмнэ
void Log(string line)
{
   int h = FileOpen(DIR + "_list.txt", FILE_READ | FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
   if(h == INVALID_HANDLE) return;
   FileSeek(h, 0, SEEK_END);
   FileWriteString(h, line + "\n");
   FileClose(h);
}

// Өмнөх удаа бүрэн татагдсан хэрэгслүүдийн жагсаалт: ",EURUSD,GBPUSD,"
string Done()
{
   string out = ",", s, p[];
   int h = FileOpen(DIR + "_list.txt", FILE_READ | FILE_TXT | FILE_ANSI | FILE_SHARE_READ);
   if(h == INVALID_HANDLE) return out;
   while(!FileIsEnding(h)) { s = FileReadString(h); if(StringSplit(s, ',', p) > 1) out += p[0] + ","; }
   FileClose(h);
   return out;
}

void OnStart()
{
   // Серверт холбогдтол хүлээнэ
   while(!IsStopped() && !TerminalInfoInteger(TERMINAL_CONNECTED)) Sleep(1000);
   if(IsStopped()) return;
   string server = AccountInfoString(ACCOUNT_SERVER);
   DIR = "Laa\\" + server + "\\";
   // Алт, мөнгө жагсаалтад байхгүй бол нэмнэ
   string ex[]; int k = StringSplit(Extra, ',', ex);
   for(int i = 0; i < k; i++) SymbolSelect(ex[i], true);
   string done = Done();
   int total = SymbolsTotal(true);
   for(int i = 0; i < total && !IsStopped(); i++)
   {
      string s = SymbolName(i, true), line = s;
      if(s == "" || StringFind(done, "," + s + ",") >= 0) continue;   // өмнө нь татсан бол алгасна
      Print("LaaExport: ", i + 1, "/", total, "  ", s);
      bool ok = true;
      for(int t = 0; t < ArraySize(TF) && ok; t++)
      {
         if(AccountInfoString(ACCOUNT_SERVER) != server) return;      // өөр данс руу шилжвэл зогсоно, дата холилдохгүй
         int n = ExportOne(s, TF[t], TN[t]);
         if(n < 0) ok = false; else line += "," + TN[t] + "=" + IntegerToString(n);
      }
      if(ok) Log(line);                                               // бүрэн татагдсаныг л тэмдэглэнэ
   }
   if(!IsStopped()) { Log("DONE"); Print("LaaExport: duuslaa"); Alert("LaaExport: duuslaa"); }
}
