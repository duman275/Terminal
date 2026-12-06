"""Bir kerelik test: var.py hazine (gece yarısı bakiyeleri). Sonra silinir."""
import sys, time; sys.path.insert(0, "scripts"); import var
t0 = time.time(); t = var.treasury({}); print("sure", round(time.time() - t0), "sn")
if t: print("bal", t["bal"], "today", t["today"]); print("daily", t["daily"][-20:]); print("eod", t["eod"][:3], t["eod"][-3:]); print("n", len(t["eod"]))
else: print("YOK")
