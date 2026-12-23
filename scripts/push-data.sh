#!/usr/bin/env bash
# Publish the data commit from a disposable Actions checkout.
set -eu
branch=${GITHUB_REF_NAME:?Missing branch}
git check-ref-format "refs/heads/$branch"
for attempt in 1 2 3; do
  if git fetch --no-tags origin "refs/heads/$branch"; then
    # A dropped connection can hide a successful push.
    if git merge-base --is-ancestor HEAD FETCH_HEAD; then
      exit 0
    fi
    # Another job may have refreshed the same data file meanwhile. Keep that
    # newer remote copy and still publish the rest. Anything else is an error.
    ok=1
    if ! git rebase FETCH_HEAD; then
      files=$(git diff --name-only --diff-filter=U)
      if [ -n "$files" ] && ! printf '%s\n' "$files" | grep -qvE '^data/[A-Za-z0-9_]+\.json$'; then
        printf '%s\n' "$files" | while IFS= read -r f; do git checkout --ours -- "$f" && git add -- "$f"; done
        echo "Çakışan dosyada uzaktaki yeni hali korundu: $(printf '%s ' $files)"
        if git diff --cached --quiet; then git rebase --skip || ok=0; else GIT_EDITOR=true git rebase --continue || ok=0; fi
      else ok=0; fi
    fi
    if [ "$ok" = 0 ]; then
      git rebase --abort || true
      echo '::error::Veri değişiklikleri birleştirilemedi. Uzak dal korunuyor.'
      exit 1
    fi
    if git push origin "HEAD:refs/heads/$branch"; then
      exit 0
    fi
  fi
  if [ "$attempt" -lt 3 ]; then sleep "$((attempt * 5))"; fi
done
echo '::error::Üç denemede veri yüklemesi doğrulanamadı.'
exit 1
