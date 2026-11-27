import { defineClientConfig } from "vuepress/client";
import { defineAsyncComponent } from "vue";
import JosephusAnimation from "./components/JosephusAnimation.vue";
import ClassroomPolitics from "./components/ClassroomPolitics.vue";

export default defineClientConfig({
  enhance({ app }) {
    app.component("ClassroomPolitics", ClassroomPolitics);
    app.component("JosephusAnimation", JosephusAnimation);
    app.component("HanoiAnimation", defineAsyncComponent(() => import("./components/HanoiAnimation.vue")));
    app.component("MonkeyPeachesAnimation", defineAsyncComponent(() => import("./components/MonkeyPeachesAnimation.vue")));
    app.component("FastPowerAnimation", defineAsyncComponent(() => import("./components/FastPowerAnimation.vue")));
    app.component("WoodcutAnimation", defineAsyncComponent(() => import("./components/WoodcutAnimation.vue")));
    app.component("LightsOutAnimation", defineAsyncComponent(() => import("./components/LightsOutAnimation.vue")));
    app.component("MergeSortAnimation", defineAsyncComponent(() => import("./components/MergeSortAnimation.vue")));
    app.component("InversionsAnimation", defineAsyncComponent(() => import("./components/InversionsAnimation.vue")));
    app.component("QuickSortAnimation", defineAsyncComponent(() => import("./components/QuickSortAnimation.vue")));
    app.component("HouseRobberAnimation", defineAsyncComponent(() => import("./components/HouseRobberAnimation.vue")));
    app.component("MaxSubarrayAnimation", defineAsyncComponent(() => import("./components/MaxSubarrayAnimation.vue")));
    app.component("MatrixChainAnimation", defineAsyncComponent(() => import("./components/MatrixChainAnimation.vue")));
    app.component("AlgorithmDemoFrame", defineAsyncComponent(() => import("./components/AlgorithmDemoFrame.vue")));
    app.component("CircuitWiringAnimation", defineAsyncComponent(() => import("./components/CircuitWiringAnimation.vue")));
    app.component("CoinChangeAnimation", defineAsyncComponent(() => import("./components/CoinChangeAnimation.vue")));
    app.component("Knapsack01Animation", defineAsyncComponent(() => import("./components/Knapsack01Animation.vue")));
    app.component("MinCostClimbingStairsAnimation", defineAsyncComponent(() => import("./components/MinCostClimbingStairsAnimation.vue")));
  },
});
