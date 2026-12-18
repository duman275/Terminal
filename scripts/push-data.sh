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
    if ! git rebase FETCH_HEAD; then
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
