#!/usr/bin/env bash
# Merges upstream into the sync branch and pushes it. Never touches the default
# branch. Writes changed=true|false, sha and count to $GITHUB_OUTPUT.
set -euo pipefail

upstream_url=${UPSTREAM_URL:-https://codeberg.org/Fijxu/patchy}
upstream_branch=${UPSTREAM_BRANCH:-master}
base=${BASE_BRANCH:-master}
branch=${SYNC_BRANCH:-upstream-sync}
output=${GITHUB_OUTPUT:-/dev/stdout}
summary=${GITHUB_STEP_SUMMARY:-/dev/stderr}

for attempt in 1 2 3 4 5; do
  git fetch --no-tags "$upstream_url" "+$upstream_branch:refs/remotes/upstream/$upstream_branch" && break
  [ "$attempt" -lt 5 ] || { echo "::error::could not fetch $upstream_url"; exit 1; }
  sleep $((attempt * ${RETRY_SECONDS:-15}))
done

target="upstream/$upstream_branch"
count=$(git rev-list --count "origin/$base..$target")
if [ "$count" -eq 0 ]; then
  echo "Already up to date with upstream." | tee -a "$summary"
  echo "changed=false" >>"$output"
  exit 0
fi

# A conflict fixed by hand is pushed to the sync branch, so reuse the branch when
# it already contains the latest upstream commit. Otherwise start over.
start="origin/$base"
if git merge-base --is-ancestor "$target" "origin/$branch" 2>/dev/null; then
  start="origin/$branch"
fi
git checkout -q -B "$branch" "$start"

for ref in "origin/$base" "$target"; do
  if ! git merge --no-edit "$ref"; then
    {
      echo "### Merging \`$ref\` conflicts in"
      git diff --name-only --diff-filter=U | sed 's/^/- `/; s/$/`/'
      echo
      echo "Fix it locally, then push to \`$branch\`:"
      echo '```sh'
      echo "git fetch origin && git fetch $upstream_url $upstream_branch"
      echo "git switch -C $branch $start"
      echo "git merge origin/$base && git merge FETCH_HEAD"
      echo "git push --force-with-lease origin $branch"
      echo '```'
    } | tee -a "$summary"
    git merge --abort
    echo "::error::upstream conflicts with this fork, see the job summary"
    exit 1
  fi
done

git push --force-with-lease origin "$branch"
{
  echo "changed=true"
  echo "count=$count"
  echo "sha=$(git rev-parse HEAD)"
} >>"$output"
