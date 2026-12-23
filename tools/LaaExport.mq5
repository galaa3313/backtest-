//+------------------------------------------------------------------+
//| LaaExport: Market Watch дээрх бүх хэрэгслийн түүхийг CSV болгоно |
//| Зөвхөн ханш уншина. Арилжааны ямар ч команд байхгүй.             |
//+------------------------------------------------------------------+
#property script_show_inputs
#property strict
input int MaxBars = 50000;   // Нэг хугацаанд хамгийн ихдээ хэдэн лаа авах

// Гаргах хугацаанууд ба файлын нэрэнд орох товчлол
ENUM_TIMEFRAMES TF[] = {PERIOD_M15, PERIOD_H1, PERIOD_H4, PERIOD_D1};
string          TN[] = {"M15", "H1", "H4", "D1"};

// Нэг хэрэгсэл, нэг хугацааны түүхийг файлд бичээд лааны тоог буцаана
int ExportOne(string sym, ENUM_TIMEFRAMES tf, string tn)
{
   MqlRates r[];
   ArraySetAsSeries(r, false);                       // хуучнаас шинэ рүү эрэмбэлнэ
   int n = 0;
   // Серверээс түүх татагдах хүртэл хэд хэдэн удаа оролдоно
   for(int a = 0; a < 25 && !IsStopped(); a++)
   {
      int m = CopyRates(sym, tf, 1, MaxBars, r);     // 1 = хаагдаагүй сүүлийн лааг оруулахгүй
      if(m > 0 && m == n) break;                     // тоо өсөхөө больсон: бүрэн татагдсан
      if(m > n) n = m;
      Sleep(300);
   }
   n = CopyRates(sym, tf, 1, MaxBars, r);
   if(n < 60) return 0;
   // Файлын нэрэнд зөвхөн үсэг, тоо үлдээнэ (EURUSD.m -> EURUSD_m)
   string safe = sym;
   StringReplace(safe, ".", "_"); StringReplace(safe, "#", ""); StringReplace(safe, "/", "");
   int h = FileOpen("Laa\\" + safe + "_" + tn + ".csv", FILE_WRITE | FILE_TXT | FILE_ANSI);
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

void OnStart()
{
   int total = SymbolsTotal(true), files = 0;        // true = зөвхөн Market Watch дээр байгаа
   int log = FileOpen("Laa\\_list.txt", FILE_WRITE | FILE_TXT | FILE_ANSI);
   for(int i = 0; i < total && !IsStopped(); i++)
   {
      string s = SymbolName(i, true), line = s;
      Comment("LaaExport: ", i + 1, "/", total, "  ", s);
      for(int k = 0; k < ArraySize(TF); k++)
      {
         int n = ExportOne(s, TF[k], TN[k]);
         if(n > 0) files++;
         line += "," + TN[k] + "=" + IntegerToString(n);
      }
      if(log != INVALID_HANDLE) { FileWriteString(log, line + "\n"); FileFlush(log); }
   }
   if(log != INVALID_HANDLE) { FileWriteString(log, "DONE " + IntegerToString(files) + "\n"); FileClose(log); }
   Comment("LaaExport: duuslaa, ", files, " file");
}
