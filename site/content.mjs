export function examples(t) {
  const chat = [
    {
      id: 'trends',
      follow: t(
        '如果只看周末，两个渠道的日均订单量各比工作日增加了多少？请改用分组柱状图比较。',
        'Compare weekday and weekend averages for each channel using grouped bars. How much did each gain?',
      ),
      name: t('数据分析', 'Sales trends'),
      hint: t('按渠道查看每日订单', 'Compare channels'),
      title: t('周末多出的订单来自哪里？', 'What drove the weekend rush?'),
      guide: t(
        '周末日均比工作日多 100 单，其中 80 单来自堂食。点击图例可单独查看一个渠道。',
        'The restaurant averaged 100 more orders per day on the weekend. Dine-in accounted for 80 of them. Select a legend item to toggle a channel.',
      ),
      prompt: t(
        '周一到周日，堂食订单分别为 86、104、90、106、124、196、168 单，外卖为 64、56、106、78、96、108、92 单。画双折线图，比较工作日和周末的日均订单量，看看增量主要来自哪个渠道。',
        'From Monday to Sunday we had 86, 104, 90, 106, 124, 196, 168 dine-in orders and 64, 56, 106, 78, 96, 108, 92 delivery orders. Plot both lines and compare daily averages on weekdays and weekends. Which channel drove the increase?',
      ),
    },
    {
      id: 'commute',
      follow: t(
        '如果骑车的舒适度在雨天降到 3 分，按原来的权重，排名会怎么变？',
        'On rainy days, the comfort score for cycling drops to 3. How does that change the ranking with the original weights?',
      ),
      name: t('方案比较', 'Compare'),
      hint: t('调整通勤偏好', 'Compare commutes'),
      title: t('上班骑车、坐地铁还是打车？', 'Bike, metro or taxi?'),
      guide: t(
        '以下是示例评分。把「省时」的权重调高，看看首选会不会变。',
        'These are sample scores. Give speed more weight and see which option comes out on top.',
      ),
      prompt: t(
        '按省钱、省时、舒适三个维度比较通勤方式，满分 10 分。骑车得分 10、6、8，地铁 8、9、6，打车 3、10、10。初始权重设为 50、30、20，让我拖动滑块看看结果怎么变。',
        'Compare my commute options on affordability, speed and comfort. Scores out of 10 are bike (10, 6, 8), metro (8, 9, 6) and taxi (3, 10, 10). Start with weights of 50, 30 and 20 and let me adjust them with sliders.',
      ),
    },
    {
      id: 'launch',
      follow: t(
        '给每项任务加上验收标准，并标记哪些任务需要在发布前一天完成。',
        'Add an acceptance check to each task and mark what must be done the day before launch.',
      ),
      name: t('项目清单', 'Project plan'),
      hint: t('跟进网站上线进度', 'Track a launch'),
      title: t('新版网站上线清单', 'Website launch checklist'),
      guide: t(
        '勾选已完成的任务，查看各阶段和整个项目的进度。',
        'Check off a task to update progress for its phase and the whole project.',
      ),
      prompt: t(
        '周五要上线新版网站。请按上线前、发布当天、上线后三个阶段，各列两项最重要的任务，做成可以逐项勾选、显示进度的清单。',
        'We’re launching a new website on Friday. Give me an interactive checklist with two priorities for each phase, before launch, on launch day and after launch. Show progress as I check off tasks.',
      ),
    },
    {
      id: 'budget',
      follow: t(
        '我想每月存下 3,000 元。在房租和交通费不变的情况下，给出两种调整方案。',
        'I want to save 3,000 CNY a month. Suggest two ways to do it without changing rent or transport costs.',
      ),
      name: t('日常预算', 'Budget'),
      hint: t('修改收支，查看结余', 'Adjust expenses'),
      title: t('这个月还能存下多少钱？', 'How much can I save this month?'),
      guide: t(
        '试着把房租改为 3,200 元，看看结余和各项支出占比的变化。',
        'Try raising rent to 3,200 CNY. Watch the balance and spending breakdown change.',
      ),
      prompt: t(
        '每月收入 8,000 元，房租 2,800 元，餐饮 1,600 元，交通 400 元，其他开销 600 元。做一张可编辑的月度预算表，算出每项支出占比和剩余金额。',
        'My monthly income is 8,000 CNY. I spend 2,800 on rent, 1,600 on food, 400 on transport and 600 on other expenses. Make an editable budget showing each category’s share of spending and the balance.',
      ),
    },
  ]
  const learning = [
    {
      id: 'sine',
      follow: t(
        '把正弦曲线换成余弦曲线，保留单位圆，解释投影方向发生了什么变化。',
        'Keep the unit circle, switch to cosine and explain how the direction of projection changes.',
      ),
      guide: t(
        '把角度从 0° 拖到 90°，观察圆上点的高度和曲线上的纵坐标如何同步变化。',
        'Drag from 0° to 90°. The point on the circle and the point on the curve rise together.',
      ),
      name: t('正弦曲线', 'Sine wave'),
      hint: t('拖动角度，观察投影', 'Adjust the angle'),
      title: t('单位圆与正弦曲线', 'The unit circle and the sine wave'),
      prompt: t(
        '为什么正弦曲线像波浪？把单位圆和正弦曲线画在一起，让我拖动角度，比较两个点的高度。',
        'Why does the sine curve look like a wave? Show the unit circle next to the curve and let me change the angle to compare the heights of the two points.',
      ),
    },
    {
      id: 'sort',
      follow: t(
        '如果输入改成已经有序的 1、2、3、4，比较次数和移动次数分别会怎样变化？',
        'For an already sorted input of 1, 2, 3, 4, what happens to the numbers of comparisons and moves?',
      ),
      guide: t(
        '拖动进度条观察元素的移动。初始数组只是起点，第一趟从第二个元素开始。',
        'Scrub through the moves. The original array is the starting point. The first pass begins with the second item.',
      ),
      name: t('插入排序', 'Insertion sort'),
      hint: t('逐步播放，自定义数组', 'Edit and play'),
      title: t('插入排序如何移动元素？', 'How does insertion sort move elements?'),
      prompt: t(
        '用插入排序将 8、4、3、6 从小到大排列。请逐步演示元素的移动和写回，让我能换一组数再试。',
        'Sort 8, 4, 3, 6 in ascending order using insertion sort. Show each shift and insertion, and let me try a different array.',
      ),
    },
    {
      id: 'tree',
      follow: t(
        '如果先访问右子树，再访问左子树，前序遍历的结果会怎样变化？',
        'What would the preorder sequence look like if we visited the right subtree before the left?',
      ),
      guide: t(
        '在前序和中序之间切换，留意根结点 A 出现在访问序列的什么位置。',
        'Switch between preorder and inorder. Watch where the root A appears in each sequence.',
      ),
      name: t('二叉树遍历', 'Binary tree'),
      hint: t('切换顺序，预测下一步', 'Predict the next node'),
      title: t('同一棵树，四种遍历顺序', 'Four ways to traverse a binary tree'),
      prompt: t(
        '用同一棵二叉树演示前序、中序、后序和层序遍历，让我预测下一个访问的结点。',
        'Show preorder, inorder, postorder and level-order traversal on the same binary tree. Let me predict which node comes next.',
      ),
    },
    {
      id: 'quiz',
      follow: t(
        '把题中的队列换成栈，保留操作顺序，再出一道题让我试试。',
        'Replace the queue with a stack, keep the operations in the same order and give me another question.',
      ),
      guide: t(
        '先尝试作答，选中选项后再看解析。想重新练习时，可以点图卡右上方的重置按钮。',
        'Pick an answer to reveal the explanation. Use the reset button in the corner to try again.',
      ),
      name: t('随堂小测', 'Quick quiz'),
      hint: t('选择答案，查看解析', 'Check your answer'),
      title: t('队列的先进先出规则', 'First in, first out'),
      prompt: t(
        '出一道关于队列先进先出的选择题，等我作答后再展示正确答案和解析。',
        'Give me a multiple-choice question about FIFO queues. Show the answer and explanation after I choose.',
      ),
    },
  ]
  return [
    { name: t('可视化对话', 'Visual Chat'), cards: chat },
    { name: t('可视化学习', 'Visual Learning'), cards: learning },
  ]
}
