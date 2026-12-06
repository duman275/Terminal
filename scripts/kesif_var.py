"""Bir kerelik test: var.py hazine hesabı (Arbitrum). Sonra silinir."""
import sys, json, time; sys.path.insert(0, "scripts"); import var
t0 = time.time(); t = var.treasury({}); print("sure", round(time.time() - t0), "sn")
if t: print("bal", t["bal"], "today", t["today"]); print("daily", t["daily"][-15:]); print("eod", t["eod"][-5:]); print("n", len(t["daily"]))
else: print("YOK")
