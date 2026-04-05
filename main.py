import sys
import numpy as np
import matplotlib.pyplot as plt
from scipy import stats  # 中央値や統計計算用（念のため）

# ====================== シミュレーション設定 ======================
n_sim = 1_000_000          # 100万人シミュレーション
days = 10                  # 10日間

# 1日あたりのチケット配布確率（4パターン）
ticket_options = np.array([10, 20, 50, 100])
probs = np.array([0.425, 0.425, 0.145, 0.005])

# あなたの結果（コマンドライン引数で指定可能、デフォルトは 140 / 8）
user_pulls = int(sys.argv[1]) if len(sys.argv) > 1 else 140
user_ss = int(sys.argv[2]) if len(sys.argv) > 2 else 8

# ====================== モンテカルロシミュレーション ======================
# 100万人 × 10日分のチケットを一気に生成
daily_tickets = np.random.choice(ticket_options, size=(n_sim, days), p=probs)

# 総ガチャ回数（総チケット枚数）
total_pulls = daily_tickets.sum(axis=1)

# SS出現数：各ガチャ回数ごとにBinomial(回数, 0.03)
# ※通常9回も10連目もSS確率は常に3%なので、回数のみで決まる
ss_counts = np.random.binomial(total_pulls, 0.03)

print("=== シミュレーション完了 ===")
print(f"平均ガチャ回数: {np.mean(total_pulls):.1f}回")
print(f"平均SS体数: {np.mean(ss_counts):.2f}体")
print(f"あなたのガチャ回数: {user_pulls}回（期待SS: {user_pulls*0.03:.2f}体）")

# ====================== 標準化して幸福度・不幸度を定義 ======================
# ガチャ回数（多いほど良い → 不幸度 = -zスコア）
mean_pulls = np.mean(total_pulls)
std_pulls = np.std(total_pulls)
z_pulls = (total_pulls - mean_pulls) / std_pulls
unhappiness_pulls = -z_pulls  # 値が大きいほど不幸（回数が少ない）

# SS出現数（多いほど幸福 → zスコアそのまま）
mean_ss = np.mean(ss_counts)
std_ss = np.std(ss_counts)
z_ss = (ss_counts - mean_ss) / std_ss
happiness_ss = z_ss

# トータル幸福度 = 回数z + SSz（両方を総合）
total_happiness = z_pulls + z_ss

# あなたの標準化値
user_z_pulls = (user_pulls - mean_pulls) / std_pulls
user_unhappiness = -user_z_pulls
user_z_ss = (user_ss - mean_ss) / std_ss
user_total_h = user_z_pulls + user_z_ss

# ====================== あなたの順位（100万人中） ======================
# ガチャ回数順位（多いほど良い）
better_pulls_pct = np.mean(total_pulls < user_pulls) * 100
top_pulls_pct = 100 - better_pulls_pct

# SS体数順位（多いほど良い）
better_ss_pct = np.mean(ss_counts < user_ss) * 100
top_ss_pct = 100 - better_ss_pct

# トータル幸福度順位（高いほど良い）
better_total_pct = np.mean(total_happiness < user_total_h) * 100
top_total_pct = 100 - better_total_pct

def get_rank_text(better_pct, top_pct):
    return f"上位 {top_pct:.2f}%" if top_pct <= 50 else f"下位 {better_pct:.2f}%"

print("\n=== あなたの順位（100万人中） ===")
print(f"ガチャ回数: あなたより少ない人は {better_pulls_pct:.2f}% → {get_rank_text(better_pulls_pct, top_pulls_pct)}")
print(f"SS体数:     あなたより少ない人は {better_ss_pct:.2f}% → {get_rank_text(better_ss_pct, top_ss_pct)}")
print(f"トータル幸福度: あなたより低い人は {better_total_pct:.2f}% → {get_rank_text(better_total_pct, top_total_pct)}")

# ====================== グラフ描画 ======================
# OSごとに存在するフォントだけを指定し、見つからないWarningを防ぐ
if sys.platform == 'darwin':
    plt.rcParams['font.family'] = 'Hiragino Sans'
elif sys.platform == 'win32':
    plt.rcParams['font.family'] = 'Meiryo'
else:
    plt.rcParams['font.family'] = 'sans-serif'

plt.rcParams['font.size'] = 12

# 縦長で画面外に出ないよう、1つのウィンドウに横並び（1行3列）でグラフを配置
fig, (ax1, ax2, ax3) = plt.subplots(1, 3, figsize=(15, 5))

# 1. ガチャ回数の分布（実測値）
ax1.hist(total_pulls, bins=40, density=True, alpha=0.7, color='crimson', edgecolor='black')
ax1.axvline(user_pulls, color='black', linewidth=3, linestyle='--', label=f'あなた ({user_pulls}回)')
ax1.set_title('ガチャ回数の分布（実測値）')
ax1.set_xlabel('総ガチャ回数 (回)')
ax1.set_ylabel('密度')
ax1.legend()
ax1.grid(True, alpha=0.3)

# 平均値を表示
mean_pulls_val = np.mean(total_pulls)
ax1.text(0.02, 0.9, f'平均: {mean_pulls_val:.1f}回',
         transform=ax1.transAxes, bbox=dict(facecolor='white', alpha=0.8))

# 2. SS出現数の分布（実測値の棒グラフ風表示）
max_ss_hist = int(np.max(ss_counts))
# 整数値なので棒が綺麗に独立するようbinsを調整
ax2.hist(ss_counts, bins=np.arange(-0.5, max_ss_hist + 1.5, 1), density=True, alpha=0.7, color='gold', edgecolor='black')
ax2.axvline(user_ss, color='black', linewidth=3, linestyle='--', label=f'あなた ({user_ss}体)')
ax2.set_title('SS出現数の分布（実測値）')
ax2.set_xlabel('SS体数 (体)')
ax2.set_ylabel('密度')
ax2.legend()
ax2.grid(True, alpha=0.3)

mean_ss_val = np.mean(ss_counts)
ax2.text(0.02, 0.9, f'平均: {mean_ss_val:.2f}体',
         transform=ax2.transAxes, bbox=dict(facecolor='white', alpha=0.8))

# 3. トータル幸福度分布（指数）
ax3.hist(total_happiness, bins=60, density=True, alpha=0.7, color='limegreen', edgecolor='black')
ax3.axvline(user_total_h, color='black', linewidth=3, linestyle='--', label=f'あなたの幸福度 ({user_total_h:.2f})')
ax3.set_title('トータル幸福度分布（指数）\n（値が大きいほど幸運）')
ax3.set_xlabel('幸福度（標準化zスコア）')
ax3.set_ylabel('密度')
ax3.legend()
ax3.grid(True, alpha=0.3)

median_total = np.median(total_happiness)
std_total = np.std(total_happiness)
ax3.text(0.02, 0.9, f'中央値: {median_total:.2f}\n標準偏差: {std_total:.2f}',
         transform=ax3.transAxes, bbox=dict(facecolor='white', alpha=0.8))

plt.tight_layout()
plt.show()

print("\n横並び（1行3列）のグラフが表示されました。")
print("・不幸度・幸福度は標準化zスコア（平均0、標準偏差1）で比較しやすくしています。")
print("・あなたの位置はコンソール出力と赤線で確認できます。")
print("・実行時間は普通のPCで数秒程度です。")