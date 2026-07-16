"use client";

import { useEffect, useMemo, useState } from "react";

export type Locale = "en" | "zh";

export const translations = {
  en: {
    common: {
      home: "Home",
      translate: "Translate",
      poster: "Poster",
      copy: "Copy",
      copied: "Copied",
      download: "Download",
      close: "Close",
      send: "Send",
      primaryNavigation: "Primary navigation",
      promolingoHome: "PromoLingo home"
    },
    home: {
      eyebrow: "Restaurant AI production desk",
      title: "Build menu assets as separate, editable workflows.",
      copy: "PromoLingo keeps translation and poster generation in their own workspaces, so each output can be tuned, reviewed, enlarged, copied, and downloaded.",
      statusLabel: "Project status",
      statusTitle: "Hackathon MVP",
      statusText: "2 independent creation workspaces",
      workspacesLabel: "Workspaces",
      openWorkspace: "Open workspace",
      features: {
        translate: {
          meta: "Translation workspace",
          title: "Localize menu pages dish by dish",
          description: "Turn uploaded menus or pasted items into market-ready translations with pricing, allergens, tone, and localization controls."
        },
        poster: {
          meta: "Poster generation workspace",
          title: "Generate campaign posters",
          description: "Create social-ready menu posters from dish photos, brand direction, layout format, audience, and visual prompts."
        }
      }
    },
    translate: {
      ariaParameters: "Translation parameters",
      ariaConversation: "Translation conversation",
      setupTitle: "Translation setup",
      setupDescription: "Upload a source menu and choose where the translated version will be used.",
      expandParameters: "Expand parameters",
      collapseParameters: "Collapse parameters",
      menuImage: "Menu image",
      uploadImage: "Upload image",
      removeUploadedImage: "Remove uploaded image",
      uploadHelp: "Upload a menu photo or screenshot to extract and translate the text.",
      targetLanguage: "Target language",
      targetLanguagesAria: "Target languages",
      customLanguage: "Custom language",
      targetLimit: (max: number, selected: number) => `Select up to ${max} languages for the translated menu output. ${selected} selected.`,
      targetLimitError: (selected: number, over: number, max: number) => `You selected ${selected} target languages. Remove ${over} to stay within the ${max} language limit.`,
      customMissingError: "Enter at least one custom language. Use commas to separate multiple languages.",
      customTargetLanguage: "Custom target language",
      customPlaceholder: "Enter a language or locale",
      customHelp: "Use this for specific locales, dialects, or markets. Separate multiple languages with commas.",
      preferences: "Translation preferences",
      defaultPrompt: "Make the dish names clear for first-time diners. Keep descriptions concise and avoid overclaiming.",
      preferencesHelp: "Describe the tone, dish naming style, allergen notes, or preferred description length.",
      generating: "Generating",
      generate: "Generate translation",
      hideDetails: "Hide image details",
      showDetails: "Show image details",
      noImageTitle: "No image generated yet",
      noImageText: "Upload a menu image, choose the target language, add your preferences, then generate a preview.",
      composerBeforeGenerate: "Generate a translation first, then ask for changes...",
      composerReady: "Ask for a shorter, more premium, or more literal version...",
      outputNavigation: "Generated output navigation",
      goToOutput: (index: number) => `Go to output ${index}`,
      pinImage: (name: string) => `Pin ${name}`,
      copyImage: (name: string) => `Copy ${name}`,
      downloadImage: (name: string) => `Download ${name}`,
      pinnedImage: "Pinned image",
      imageDetails: "Image details",
      detailsLabel: "Selected image details",
      detailRows: {
        fileName: "File name",
        fileSize: "File size",
        type: "Type",
        resolution: "Resolution",
        width: "Width",
        height: "Height"
      },
      languageLabels: {
        English: "English",
        Japanese: "Japanese",
        Korean: "Korean",
        Spanish: "Spanish",
        French: "French",
        Arabic: "Arabic",
        German: "German",
        Italian: "Italian",
        Portuguese: "Portuguese",
        Thai: "Thai",
        Vietnamese: "Vietnamese",
        Indonesian: "Indonesian"
      }
    },
    poster: {
      backHome: "Home",
      eyebrow: "Poster Studio",
      title: "Generate restaurant posters as editable visual concepts.",
      generate: "Generate posters",
      generating: "Generating",
      ariaParameters: "Poster parameters",
      ariaConversation: "Poster conversation",
      campaignInput: "Campaign input",
      restaurantName: "Restaurant name",
      posterHeadline: "Poster headline",
      offer: "Offer or subcopy",
      uploadImage: "Upload dish or menu image",
      visualControls: "Visual controls",
      format: "Format",
      style: "Style",
      audience: "Audience",
      palette: "Palette",
      outputLanguage: "Output language",
      creativeBrief: "Creative brief",
      creativeDirection: "Creative direction",
      emptyTitle: "No posters generated yet",
      emptyText: "Choose the poster format, style, audience, and creative direction, then generate a draft.",
      composerPlaceholder: "Ask for a bolder, cleaner, shorter, or warmer version...",
      openPoster: (title: string) => `Open ${title}`,
      copyPoster: (title: string) => `Copy ${title}`,
      downloadPoster: (title: string) => `Download ${title}`,
      options: {
        formats: {
          "Square social post": "Square social post",
          "Story poster": "Story poster",
          "A4 menu insert": "A4 menu insert",
          "Delivery banner": "Delivery banner"
        },
        styles: {
          "Clean editorial": "Clean editorial",
          "Bold launch": "Bold launch",
          "Warm neighborhood": "Warm neighborhood",
          "Premium dining": "Premium dining",
          "Festival menu": "Festival menu"
        },
        audiences: {
          "Local diners": "Local diners",
          Tourists: "Tourists",
          "Office lunch crowd": "Office lunch crowd",
          "Family dinner": "Family dinner",
          "Delivery customers": "Delivery customers"
        },
        palettes: {
          "Brand blue and cyan": "Brand blue and cyan",
          "Charcoal and gold": "Charcoal and gold",
          "Fresh green and white": "Fresh green and white",
          "Tomato red and cream": "Tomato red and cream"
        }
      }
    }
  },
  zh: {
    common: {
      home: "首页",
      translate: "翻译",
      poster: "海报",
      copy: "复制",
      copied: "已复制",
      download: "下载",
      close: "关闭",
      send: "发送",
      primaryNavigation: "主导航",
      promolingoHome: "PromoLingo 首页"
    },
    home: {
      eyebrow: "餐厅 AI 内容工作台",
      title: "用独立、可编辑的流程生成菜单资产。",
      copy: "PromoLingo 将菜单翻译和海报生成放在独立工作区中，每个输出都可以继续调整、审核、放大、复制和下载。",
      statusLabel: "项目状态",
      statusTitle: "Hackathon MVP",
      statusText: "2 个独立创作工作区",
      workspacesLabel: "工作区",
      openWorkspace: "打开工作区",
      features: {
        translate: {
          meta: "菜单翻译工作区",
          title: "逐道菜本地化菜单页面",
          description: "将上传的菜单或粘贴的菜品内容转成适合目标市场的翻译，并支持价格、过敏原、语气和本地化控制。"
        },
        poster: {
          meta: "海报生成工作区",
          title: "生成活动推广海报",
          description: "根据菜品照片、品牌方向、版式规格、受众和视觉提示词，生成适合社交媒体发布的菜单海报。"
        }
      }
    },
    translate: {
      ariaParameters: "翻译参数",
      ariaConversation: "翻译对话",
      setupTitle: "翻译设置",
      setupDescription: "上传源菜单，并选择翻译后的菜单将用于哪个市场。",
      expandParameters: "展开参数",
      collapseParameters: "收起参数",
      menuImage: "菜单图片",
      uploadImage: "上传图片",
      removeUploadedImage: "移除已上传图片",
      uploadHelp: "上传菜单照片或截图，用于识别并翻译其中的文字。",
      targetLanguage: "目标语言",
      targetLanguagesAria: "目标语言",
      customLanguage: "自定义语言",
      targetLimit: (max: number, selected: number) => `最多选择 ${max} 种语言用于菜单翻译输出。已选择 ${selected} 种。`,
      targetLimitError: (selected: number, over: number, max: number) => `你选择了 ${selected} 种目标语言。请移除 ${over} 种，保持在 ${max} 种语言限制内。`,
      customMissingError: "请输入至少一种自定义语言。可用逗号分隔多个语言。",
      customTargetLanguage: "自定义目标语言",
      customPlaceholder: "输入语言或地区",
      customHelp: "适用于特定地区、方言或市场。多个语言请用逗号分隔。",
      preferences: "翻译偏好",
      defaultPrompt: "让菜名对第一次到店的顾客也清晰易懂。描述保持简洁，不要过度夸张。",
      preferencesHelp: "描述语气、菜名风格、过敏原说明或菜品描述长度偏好。",
      generating: "生成中",
      generate: "生成翻译",
      hideDetails: "隐藏图片详情",
      showDetails: "显示图片详情",
      noImageTitle: "还没有生成图片",
      noImageText: "上传菜单图片、选择目标语言、填写偏好后，生成预览结果。",
      composerBeforeGenerate: "先生成翻译，然后再要求修改...",
      composerReady: "要求改得更短、更高级或更直译...",
      outputNavigation: "生成结果导航",
      goToOutput: (index: number) => `跳转到第 ${index} 个结果`,
      pinImage: (name: string) => `固定 ${name}`,
      copyImage: (name: string) => `复制 ${name}`,
      downloadImage: (name: string) => `下载 ${name}`,
      pinnedImage: "固定图片",
      imageDetails: "图片详情",
      detailsLabel: "所选图片详情",
      detailRows: {
        fileName: "文件名",
        fileSize: "文件大小",
        type: "类型",
        resolution: "分辨率",
        width: "宽度",
        height: "高度"
      },
      languageLabels: {
        English: "英语",
        Japanese: "日语",
        Korean: "韩语",
        Spanish: "西班牙语",
        French: "法语",
        Arabic: "阿拉伯语",
        German: "德语",
        Italian: "意大利语",
        Portuguese: "葡萄牙语",
        Thai: "泰语",
        Vietnamese: "越南语",
        Indonesian: "印尼语"
      }
    },
    poster: {
      backHome: "首页",
      eyebrow: "海报工作室",
      title: "将餐厅海报生成可继续编辑的视觉方案。",
      generate: "生成海报",
      generating: "生成中",
      ariaParameters: "海报参数",
      ariaConversation: "海报对话",
      campaignInput: "活动输入",
      restaurantName: "餐厅名称",
      posterHeadline: "海报标题",
      offer: "优惠或副标题",
      uploadImage: "上传菜品或菜单图片",
      visualControls: "视觉控制",
      format: "规格",
      style: "风格",
      audience: "受众",
      palette: "配色",
      outputLanguage: "输出语言",
      creativeBrief: "创意简报",
      creativeDirection: "创意方向",
      emptyTitle: "还没有生成海报",
      emptyText: "选择海报规格、风格、受众和创意方向，然后生成草稿。",
      composerPlaceholder: "要求改得更大胆、更干净、更短或更温暖...",
      openPoster: (title: string) => `打开 ${title}`,
      copyPoster: (title: string) => `复制 ${title}`,
      downloadPoster: (title: string) => `下载 ${title}`,
      options: {
        formats: {
          "Square social post": "方形社媒帖子",
          "Story poster": "竖版 Story 海报",
          "A4 menu insert": "A4 菜单插页",
          "Delivery banner": "外卖横幅"
        },
        styles: {
          "Clean editorial": "简洁杂志风",
          "Bold launch": "醒目上新风",
          "Warm neighborhood": "温暖街坊风",
          "Premium dining": "高级餐饮风",
          "Festival menu": "节日菜单风"
        },
        audiences: {
          "Local diners": "本地食客",
          Tourists: "游客",
          "Office lunch crowd": "办公午餐人群",
          "Family dinner": "家庭晚餐",
          "Delivery customers": "外卖顾客"
        },
        palettes: {
          "Brand blue and cyan": "品牌蓝与青色",
          "Charcoal and gold": "炭黑与金色",
          "Fresh green and white": "清新绿与白色",
          "Tomato red and cream": "番茄红与奶油色"
        }
      }
    }
  }
} as const;

export type Translation = (typeof translations)[Locale];

export function useI18n() {
  const [locale, setLocale] = useState<Locale>(() => readBootstrappedLocale() ?? detectLocale());

  useEffect(() => {
    function updateLocale() {
      const nextLocale = detectLocale();
      syncDocumentLocale(nextLocale);
      setLocale(nextLocale);
    }

    updateLocale();
    window.addEventListener("languagechange", updateLocale);
    return () => window.removeEventListener("languagechange", updateLocale);
  }, []);

  useEffect(() => {
    syncDocumentLocale(locale);
  }, [locale]);

  return useMemo(() => ({ locale, t: translations[locale] }), [locale]);
}

function detectLocale(): Locale {
  const languageSignals = getBrowserLanguageSignals();

  return languageSignals.some(isChineseLocale) ? "zh" : "en";
}

function readBootstrappedLocale(): Locale | null {
  if (typeof document === "undefined") {
    return null;
  }

  return parseLocale(document.documentElement.dataset.promolingoLocale);
}

function syncDocumentLocale(locale: Locale) {
  if (typeof document === "undefined") {
    return;
  }

  document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
  document.documentElement.dataset.promolingoLocale = locale;
}

function getBrowserLanguageSignals() {
  if (typeof navigator === "undefined") {
    return [];
  }

  const languageSignals = [
    ...(navigator.languages?.length ? navigator.languages : []),
    navigator.language
  ];

  if (typeof Intl !== "undefined") {
    languageSignals.push(
      Intl.DateTimeFormat().resolvedOptions().locale,
      Intl.NumberFormat().resolvedOptions().locale
    );
  }

  return languageSignals;
}

function isChineseLocale(locale: string | undefined) {
  return Boolean(locale?.toLowerCase().startsWith("zh"));
}

function parseLocale(locale: string | undefined): Locale | null {
  if (locale === "zh" || locale === "en") {
    return locale;
  }

  return null;
}
