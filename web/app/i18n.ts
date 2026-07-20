"use client";

import { useEffect, useMemo, useState } from "react";
import { defaultLocale, getHtmlLang, getTextDirection, isSupportedLocale, Locale, resolveLocale } from "./i18n-config";

const en = {
  common: {
    home: "Home",
    translate: "Translate",
    poster: "Poster",
    copy: "Copy",
    copied: "Copied",
    download: "Download",
    close: "Close",
    send: "Send",
    new: "New",
    archive: "Archive",
    primaryNavigation: "Primary navigation",
    promolingoHome: "PromoLingo home",
    generationFailed: "Generation failed",
    loadingOptions: "Loading options...",
    uploadRequired: "Please upload at least one image first.",
    share: "Share"
  },
  home: {
    eyebrow: "AI content desk for hospitality & entertainment venues",
    title: "Build promo assets as separate, editable workflows.",
    copy: "PromoLingo keeps translation, poster, and social generation in their own workspaces, so each output can be tuned, reviewed, enlarged, copied, and downloaded.",
    workspacesLabel: "Workspaces",
    featuresTitle: "Turn ideas into promo-ready content, fast.",
    openWorkspace: "Open workspace",
    tryNow: "Learn more",
    features: {
      translate: {
        meta: "Translation workspace",
        title: "Localize your content",
        description: "Turn uploaded materials or pasted text into market-ready translations with tone and localization controls."
      },
      poster: {
        meta: "Poster generation workspace",
        title: "Generate campaign posters",
        description: "Create social-ready posters from your venue images, brand direction, layout format, audience, and visual prompts."
      },
      share: {
        meta: "Social caption workspace",
        title: "Write posts for X",
        description: "Turn your campaign details into a ready-to-post X caption with hashtags, then jump straight to the X composer."
      }
    }
  },
  translate: {
    ariaParameters: "Translation parameters",
    ariaConversation: "Translation conversation",
    setupTitle: "Translation setup",
    setupDescription: "Upload a source menu and choose where the translated version will be used.",
    sessionLabel: "Translation sessions",
    newSession: "New translation session",
    switchSession: "Switch translation session",
    archiveSession: "Archive translation session",
    untitledSession: "Untitled translation",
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
    sidebarChatHint: "Use the chat box at the bottom of the workspace to send the prompt and generate the translation.",
    generating: "Generating",
    generate: "Generate translation",
    hideDetails: "Hide image details",
    showDetails: "Show image details",
    noImageTitle: "No image generated yet",
    noImageText: "Upload a menu image, choose the target language, then send the prompt below to generate a preview.",
    composerBeforeGenerate: "Send this prompt to generate the first translation...",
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
    setupTitle: "Poster setup",
    setupDescription: "Upload any restaurant image, then define the campaign direction for the poster.",
    sessionLabel: "Poster sessions",
    newSession: "New poster session",
    switchSession: "Switch poster session",
    archiveSession: "Archive poster session",
    untitledSession: "Untitled poster",
    expandParameters: "Expand parameters",
    collapseParameters: "Collapse parameters",
    campaignInput: "Campaign input",
    restaurantName: "Restaurant name",
    restaurantNameHelp: "Use the customer-facing restaurant or brand name.",
    posterHeadline: "Theme",
    headlineHelp: "Keep this short enough to work as the main poster message.",
    uploadImage: "Upload image",
    removeUploadedImage: "Remove uploaded image",
    uploadHelp: "Upload any restaurant image, such as dishes, menus, interiors, storefronts, or reference photos.",
    visualControls: "Visual controls",
    format: "Format",
    formatHelp: "Choose the output shape for the final marketing asset.",
    style: "Style",
    styleHelp: "Select the visual tone the poster should follow.",
    audience: "Audience",
    audienceHelp: "Choose the diners this poster is meant to attract.",
    palette: "Palette",
    paletteHelp: "Pick a color direction for the generated visual.",
    outputLanguage: "Output language",
    outputLanguageHelp: "Set the language used in the poster copy.",
    customOption: "Custom...",
    customFormatPlaceholder: "Enter a custom format",
    customStylePlaceholder: "Enter a custom style",
    customAudiencePlaceholder: "Enter a custom audience",
    customPalettePlaceholder: "Enter a custom palette",
    creativeBrief: "Creative brief",
    creativeDirection: "Creative direction",
    creativeDirectionHelp: "Describe layout, mood, typography, and any must-have details.",
    sidebarChatHint: "Use the chat box at the bottom of the workspace to send the creative direction and generate posters.",
    defaults: {
      restaurantName: "Lotus Table",
      headline: "Weekend Comfort Dining",
      offer: "Weekend lunch special",
      outputLanguage: "English",
      creativeDirection: "Create a refined restaurant poster with clear dish photography, concise text hierarchy, and enough empty space for a QR code."
    },
    emptyTitle: "No posters generated yet",
    emptyText: "Choose the poster format, style, and audience, then send the prompt below to generate a draft.",
    composerBeforeGenerate: "Send this prompt to generate the first poster...",
    composerPlaceholder: "Ask for a bolder, cleaner, shorter, or warmer version...",
    outputNavigation: "Generated poster navigation",
    goToOutput: (index: number) => `Go to poster ${index}`,
    pinPoster: (title: string) => `Pin ${title}`,
    pinnedPoster: "Pinned poster",
    posterDetails: "Poster details",
    hideDetails: "Hide poster details",
    showDetails: "Show poster details",
    detailsLabel: "Selected poster details",
    openPoster: (title: string) => `Open ${title}`,
    copyPoster: (title: string) => `Copy ${title}`,
    downloadPoster: (title: string) => `Download ${title}`,
    compliance: {
      categories: {
        ethnicity: "ethnicity",
        religion: "religion",
        diversity_inclusion: "diversity & inclusion"
      },
      regeneratedMessage: (category: string, reason: string) =>
        reason
          ? `⚠️ The first version of this poster was flagged by an automated compliance review${category ? ` (${category})` : ""} and was automatically regenerated. Reason: ${reason}`
          : `⚠️ The first version of this poster was flagged by an automated compliance review${category ? ` (${category})` : ""} and was automatically regenerated.`
    },
    options: {
      formats: {
        "Square social post": "Square social post",
        "Story poster": "Story poster",
        "A4 menu insert": "A4 menu insert",
        "Delivery banner": "Delivery banner",
        None: "None"
      },
      styles: {
        "Clean editorial": "Clean editorial",
        "Bold launch": "Bold launch",
        "Warm neighborhood": "Warm neighborhood",
        "Premium dining": "Premium dining",
        "Festival menu": "Festival menu",
        None: "None"
      },
      audiences: {
        "Local diners": "Local diners",
        Tourists: "Tourists",
        "Office lunch crowd": "Office lunch crowd",
        "Family dinner": "Family dinner",
        "Delivery customers": "Delivery customers",
        None: "None"
      },
      palettes: {
        "Brand blue and cyan": "Brand blue and cyan",
        "Charcoal and gold": "Charcoal and gold",
        "Fresh green and white": "Fresh green and white",
        "Tomato red and cream": "Tomato red and cream",
        None: "None"
      }
    }
  },
  share: {
    eyebrow: "Social Studio",
    title: "Turn a campaign into a ready-to-post X caption.",
    ariaParameters: "Caption parameters",
    sessionLabel: "Share sessions",
    newSession: "New share session",
    switchSession: "Switch share session",
    archiveSession: "Archive share session",
    untitledSession: "Untitled post",
    expandParameters: "Expand parameters",
    collapseParameters: "Collapse parameters",
    setupTitle: "Caption setup",
    setupDescription: "Describe the promotion and audience, then generate a post you can publish on X.",
    platform: "Platform",
    platformHelp: "Choose where this post will be published.",
    uploadImage: "Poster image (optional)",
    removeUploadedImage: "Remove uploaded image",
    uploadHelp: "Attach your generated poster to preview and download it. X cannot auto-attach images, so you'll add it manually when posting.",
    restaurantName: "Restaurant name",
    restaurantNameHelp: "Use the customer-facing restaurant or brand name.",
    headline: "Theme",
    headlineHelp: "The main message or campaign this post is about.",
    offer: "Offer",
    offerHelp: "Any deal, discount, or special worth highlighting.",
    audience: "Audience",
    audienceHelp: "Choose who this post should speak to.",
    outputLanguage: "Output language",
    outputLanguageHelp: "Set the language for the generated caption.",
    extraNotes: "Extra notes",
    extraNotesHelp: "Add tone, must-have wording, emojis, or anything else to guide the caption.",
    sidebarChatHint: "Use the chat box at the bottom of the workspace to send the caption prompt and generate the post.",
    defaults: {
      restaurantName: "Lotus Table",
      headline: "Weekend Comfort Dining",
      initialPrompt: "Write a concise X post with a warm, polished tone. Include one clear reason to visit and a few relevant hashtags."
    },
    customOption: "Custom...",
    customAudiencePlaceholder: "Enter a custom audience",
    generate: "Generate caption",
    generating: "Generating",
    emptyTitle: "No caption generated yet",
    emptyText: "Fill in the campaign details on the left, then send the prompt below to generate a caption for X.",
    resultTitle: "X caption",
    ariaConversation: "Caption conversation",
    composerPlaceholder: "Describe how to adjust the caption (e.g. shorter, add an emoji, more playful)…",
    composerBeforeGenerate: "Send this prompt to generate the first caption...",
    hashtagsLabel: "Hashtags",
    charCount: (count: number, max: number) => `${count} / ${max}`,
    overLimit: "This caption is over the X limit. Shorten it or regenerate.",
    copyText: "Copy caption",
    openX: "Open in X",
    downloadImage: "Download image",
    imageHint: "X can't auto-attach images. Download the poster and add it in the X composer.",
    missingFields: "Enter at least a restaurant name or theme first.",
    options: {
      platforms: {
        X: "X (Twitter)"
      },
      audiences: {
        "Local diners": "Local diners",
        Tourists: "Tourists",
        "Office lunch crowd": "Office lunch crowd",
        "Family dinner": "Family dinner",
        "Delivery customers": "Delivery customers",
        None: "None"
      }
    }
  }
};

export type Translation = typeof en;

type TranslationOverrides<T> = {
  [K in keyof T]?: T[K] extends (...args: infer Args) => infer Return
    ? (...args: Args) => Return
    : T[K] extends object
      ? TranslationOverrides<T[K]>
      : T[K];
};

export const translations = {
  en,
  "zh-CN": createTranslation({
    common: {
      home: "首页",
      translate: "翻译",
      poster: "海报",
      copy: "复制",
      copied: "已复制",
      download: "下载",
      close: "关闭",
      send: "发送",
      new: "新建",
      archive: "归档",
      primaryNavigation: "主导航",
      promolingoHome: "PromoLingo 首页",
      generationFailed: "生成失败",
      loadingOptions: "正在加载选项...",
      uploadRequired: "请先至少上传一张图片。",
      share: "分享"
    },
    home: {
      eyebrow: "娱乐餐饮场所 AI 内容工作台",
      title: "让每一次推广\n都跨越语言",
      copy: "面向商家，一站式生成多语言内容、精美海报与可分享的营销素材。",
      workspacesLabel: "工作区",
      featuresTitle: "把想法快速变成内容",
      openWorkspace: "打开工作区",
      tryNow: "了解更多",
      features: {
        translate: {
          meta: "翻译工作区",
          title: "本地化你的内容",
          description: "将上传的素材或粘贴的文本转成适合目标市场的翻译，并支持语气和本地化控制。"
        },
        poster: {
          meta: "海报生成工作区",
          title: "生成活动推广海报",
          description: "根据场所照片、品牌方向、版式规格、受众和视觉提示词，生成适合社交媒体发布的推广海报。"
        },
        share: {
          meta: "社媒文案工作区",
          title: "一键生成 X 推文",
          description: "把活动信息转成可直接发布的 X 推文和话题标签，然后跳转到 X 发布页。"
        }
      }
    },
    translate: {
      ariaParameters: "翻译参数",
      ariaConversation: "翻译对话",
      setupTitle: "翻译设置",
      setupDescription: "上传源菜单，并选择翻译后的菜单将用于哪个市场。",
      sessionLabel: "翻译会话",
      newSession: "新建翻译会话",
      switchSession: "切换翻译会话",
      archiveSession: "归档翻译会话",
      untitledSession: "未命名翻译",
      expandParameters: "展开参数",
      collapseParameters: "收起参数",
      menuImage: "菜单图片",
      uploadImage: "上传图片",
      removeUploadedImage: "移除已上传图片",
      uploadHelp: "上传菜单照片或截图，用于识别并翻译其中的文字。",
      targetLanguage: "目标语言",
      targetLanguagesAria: "目标语言",
      customLanguage: "自定义语言",
      targetLimit: (max, selected) => `最多选择 ${max} 种语言用于菜单翻译输出。已选择 ${selected} 种。`,
      targetLimitError: (selected, over, max) => `你选择了 ${selected} 种目标语言。请移除 ${over} 种，保持在 ${max} 种语言限制内。`,
      customMissingError: "请输入至少一种自定义语言。可用逗号分隔多个语言。",
      customTargetLanguage: "自定义目标语言",
      customPlaceholder: "输入语言或地区",
      customHelp: "适用于特定地区、方言或市场。多个语言请用逗号分隔。",
      preferences: "翻译偏好",
      defaultPrompt: "让菜名对第一次到店的顾客也清晰易懂。描述保持简洁，不要过度夸张。",
      preferencesHelp: "描述语气、菜名风格、过敏原说明或菜品描述长度偏好。",
      sidebarChatHint: "请使用工作区底部的聊天框发送提示词，并生成翻译结果。",
      generating: "生成中",
      generate: "生成翻译",
      hideDetails: "隐藏图片详情",
      showDetails: "显示图片详情",
      noImageTitle: "还没有生成图片",
      noImageText: "上传菜单图片并选择目标语言后，在下方发送提示词生成预览结果。",
      composerBeforeGenerate: "发送这条提示词以生成第一版翻译...",
      composerReady: "要求改得更短、更高级或更直译...",
      outputNavigation: "生成结果导航",
      goToOutput: (index) => `跳转到第 ${index} 个结果`,
      pinImage: (name) => `固定 ${name}`,
      copyImage: (name) => `复制 ${name}`,
      downloadImage: (name) => `下载 ${name}`,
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
      setupTitle: "海报设置",
      setupDescription: "上传任意餐厅相关图片，并定义海报的活动方向。",
      sessionLabel: "海报会话",
      newSession: "新建海报会话",
      switchSession: "切换海报会话",
      archiveSession: "归档海报会话",
      untitledSession: "未命名海报",
      expandParameters: "展开参数",
      collapseParameters: "收起参数",
      campaignInput: "活动输入",
      restaurantName: "餐厅名称",
      restaurantNameHelp: "填写面向顾客展示的餐厅或品牌名称。",
      posterHeadline: "主题",
      headlineHelp: "保持简短，适合作为海报的核心信息。",
      uploadImage: "上传图片",
      removeUploadedImage: "移除已上传图片",
      uploadHelp: "上传任意餐厅相关图片，例如菜品、菜单、店内装修、门店外观或参考图片。",
      visualControls: "视觉控制",
      format: "规格",
      formatHelp: "选择最终营销素材的输出尺寸。",
      style: "风格",
      styleHelp: "选择海报需要遵循的视觉语气。",
      audience: "受众",
      audienceHelp: "选择这张海报想吸引的顾客人群。",
      palette: "配色",
      paletteHelp: "选择生成视觉的颜色方向。",
      outputLanguage: "输出语言",
      outputLanguageHelp: "设置海报文案使用的语言。",
      customOption: "自定义...",
      customFormatPlaceholder: "输入自定义规格",
      customStylePlaceholder: "输入自定义风格",
      customAudiencePlaceholder: "输入自定义受众",
      customPalettePlaceholder: "输入自定义配色",
      creativeBrief: "创意简报",
      creativeDirection: "创意方向",
      creativeDirectionHelp: "描述版式、氛围、字体和必须包含的细节。",
      sidebarChatHint: "请使用工作区底部的聊天框发送创意方向，并生成海报。",
      defaults: {
        restaurantName: "莲花小馆",
        headline: "周末暖心聚餐",
        offer: "周末午餐特惠",
        outputLanguage: "中文",
        creativeDirection: "生成一张精致的餐厅海报，突出清晰的菜品摄影、简洁的文字层级，并预留足够空间放置二维码。"
      },
      emptyTitle: "还没有生成海报",
      emptyText: "选择海报规格、风格和受众后，在下方发送提示词生成草稿。",
      composerBeforeGenerate: "发送这条提示词以生成第一版海报...",
      composerPlaceholder: "要求改得更大胆、更干净、更短或更温暖...",
      outputNavigation: "生成海报导航",
      goToOutput: (index) => `跳转到第 ${index} 张海报`,
      pinPoster: (title) => `固定 ${title}`,
      pinnedPoster: "固定海报",
      posterDetails: "海报详情",
      hideDetails: "隐藏海报详情",
      showDetails: "显示海报详情",
      detailsLabel: "所选海报详情",
      openPoster: (title) => `打开 ${title}`,
      copyPoster: (title) => `复制 ${title}`,
      downloadPoster: (title) => `下载 ${title}`,
      compliance: {
        categories: {
          ethnicity: "民族",
          religion: "宗教",
          diversity_inclusion: "多元与包容"
        },
        regeneratedMessage: (category, reason) =>
          reason
            ? `⚠️ 这张海报的初版被自动合规审查判定为不合规${category ? `（${category}）` : ""}，已自动重新生成。原因：${reason}`
            : `⚠️ 这张海报的初版被自动合规审查判定为不合规${category ? `（${category}）` : ""}，已自动重新生成。`
      },
      options: {
        formats: {
          "Square social post": "方形社媒帖子",
          "Story poster": "竖版 Story 海报",
          "A4 menu insert": "A4 菜单插页",
          "Delivery banner": "外卖横幅",
          None: "无"
        },
        styles: {
          "Clean editorial": "简洁杂志风",
          "Bold launch": "醒目上新风",
          "Warm neighborhood": "温暖街坊风",
          "Premium dining": "高级餐饮风",
          "Festival menu": "节日菜单风",
          None: "无"
        },
        audiences: {
          "Local diners": "本地食客",
          Tourists: "游客",
          "Office lunch crowd": "办公午餐人群",
          "Family dinner": "家庭晚餐",
          "Delivery customers": "外卖顾客",
          None: "无"
        },
        palettes: {
          "Brand blue and cyan": "品牌蓝与青色",
          "Charcoal and gold": "炭黑与金色",
          "Fresh green and white": "清新绿与白色",
          "Tomato red and cream": "番茄红与奶油色",
          None: "无"
        }
      }
    },
    share: {
      eyebrow: "社媒工作台",
      title: "把活动信息转成可直接发布的 X 推文。",
      ariaParameters: "文案参数",
      sessionLabel: "分享会话",
      newSession: "新建分享会话",
      switchSession: "切换分享会话",
      archiveSession: "归档分享会话",
      untitledSession: "未命名推文",
      expandParameters: "展开参数",
      collapseParameters: "收起参数",
      setupTitle: "文案设置",
      setupDescription: "描述本次活动和受众，即可生成可在 X 上发布的推文。",
      platform: "平台",
      platformHelp: "选择这条推文要发布的平台。",
      uploadImage: "海报图片（可选）",
      removeUploadedImage: "移除已上传图片",
      uploadHelp: "上传生成的海报以便预览和下载。X 无法自动附带图片，发布时需要你手动添加。",
      restaurantName: "餐厅名称",
      restaurantNameHelp: "使用面向顾客的餐厅或品牌名称。",
      headline: "主题",
      headlineHelp: "这条推文要传达的主要信息或活动。",
      offer: "优惠",
      offerHelp: "值得重点突出的折扣、优惠或特惠。",
      audience: "受众",
      audienceHelp: "选择这条推文想要吸引的人群。",
      outputLanguage: "输出语言",
      outputLanguageHelp: "设置生成推文使用的语言。",
      extraNotes: "补充说明",
      extraNotesHelp: "补充语气、必须包含的措辞、表情符号或其他生成要求。",
      sidebarChatHint: "请使用工作区底部的聊天框发送文案提示词，并生成推文。",
      defaults: {
        restaurantName: "莲花小馆",
        headline: "周末暖心聚餐",
        initialPrompt: "生成一条简洁、有温度、适合发布在 X 的推广文案。突出一个到店理由，并加入几个相关话题标签。"
      },
      customOption: "自定义...",
      customAudiencePlaceholder: "输入自定义受众",
      generate: "生成推文",
      generating: "生成中",
      emptyTitle: "尚未生成推文",
      emptyText: "在左侧填写活动信息后，在下方发送提示词生成一条 X 推文。",
      resultTitle: "X 推文",
      ariaConversation: "推文对话",
      composerPlaceholder: "描述如何调整推文（例如：更短、加个表情、更活泼）……",
      composerBeforeGenerate: "发送这条提示词以生成第一版推文。",
      hashtagsLabel: "话题标签",
      charCount: (count: number, max: number) => `${count} / ${max}`,
      overLimit: "推文超出 X 的字数限制，请缩短或重新生成。",
      copyText: "复制推文",
      openX: "在 X 中打开",
      downloadImage: "下载图片",
      imageHint: "X 无法自动附带图片。请下载海报，在 X 发布页手动添加。",
      missingFields: "请至少填写餐厅名称或主题。",
      options: {
        platforms: {
          X: "X（推特）"
        },
        audiences: {
          "Local diners": "本地食客",
          Tourists: "游客",
          "Office lunch crowd": "办公午餐人群",
          "Family dinner": "家庭晚餐",
          "Delivery customers": "外卖顾客",
          None: "无"
        }
      }
    }
  }),
  ja: createTranslation({
    common: {
      home: "ホーム",
      translate: "翻訳",
      poster: "ポスター",
      copy: "コピー",
      copied: "コピー済み",
      download: "ダウンロード",
      close: "閉じる",
      send: "送信",
      new: "新規",
      archive: "アーカイブ",
      primaryNavigation: "メインナビゲーション",
      promolingoHome: "PromoLingo ホーム"
    },
    home: {
      eyebrow: "飲食・エンタメ施設向け AI 制作デスク",
      title: "販促素材を独立した編集可能なワークフローで作成。",
      copy: "PromoLingo は翻訳、ポスター、SNS 文案の生成を別々のワークスペースに分け、各出力を調整、確認、拡大、コピー、ダウンロードできます。",
      workspacesLabel: "ワークスペース",
      openWorkspace: "ワークスペースを開く",
      features: {
        translate: {
          meta: "翻訳ワークスペース",
          title: "コンテンツをローカライズ",
          description: "アップロードした素材や貼り付けたテキストを、市場に合う翻訳へ変換し、トーンやローカライズ方針を調整できます。"
        },
        poster: {
          meta: "ポスター生成ワークスペース",
          title: "キャンペーンポスターを生成",
          description: "施設の写真、ブランド方針、レイアウト形式、対象客、ビジュアルプロンプトから、SNS 向け販促ポスターを作成します。"
        }
      }
    },
    translate: {
      ariaParameters: "翻訳パラメーター",
      ariaConversation: "翻訳チャット",
      setupTitle: "翻訳設定",
      setupDescription: "元のメニューをアップロードし、翻訳版を使う市場を選択します。",
      sessionLabel: "翻訳セッション",
      newSession: "新しい翻訳セッション",
      switchSession: "翻訳セッションを切り替え",
      archiveSession: "翻訳セッションをアーカイブ",
      untitledSession: "無題の翻訳",
      expandParameters: "パラメーターを展開",
      collapseParameters: "パラメーターを閉じる",
      menuImage: "メニュー画像",
      uploadImage: "画像をアップロード",
      removeUploadedImage: "アップロード画像を削除",
      uploadHelp: "メニュー写真またはスクリーンショットをアップロードして、文字を抽出して翻訳します。",
      targetLanguage: "翻訳先言語",
      targetLanguagesAria: "翻訳先言語",
      customLanguage: "カスタム言語",
      targetLimit: (max, selected) => `翻訳メニューの出力言語は最大 ${max} 件まで選択できます。現在 ${selected} 件選択中。`,
      targetLimitError: (selected, over, max) => `${selected} 件の翻訳先言語が選択されています。上限 ${max} 件に収めるため ${over} 件削除してください。`,
      customMissingError: "カスタム言語を 1 つ以上入力してください。複数の場合はカンマで区切れます。",
      customTargetLanguage: "カスタム翻訳先言語",
      customPlaceholder: "言語またはロケールを入力",
      customHelp: "特定の地域、方言、市場向けに使います。複数の言語はカンマで区切ります。",
      preferences: "翻訳の好み",
      defaultPrompt: "初めて来店するお客様にも料理名が分かりやすいようにしてください。説明は簡潔にし、過度な表現は避けてください。",
      preferencesHelp: "トーン、料理名の付け方、アレルゲン表記、説明の長さの希望を記入します。",
      generating: "生成中",
      generate: "翻訳を生成",
      hideDetails: "画像詳細を隠す",
      showDetails: "画像詳細を表示",
      noImageTitle: "生成された画像はまだありません",
      noImageText: "メニュー画像をアップロードし、翻訳先言語と好みを選択してプレビューを生成します。",
      composerBeforeGenerate: "先に翻訳を生成してから修正を依頼してください...",
      composerReady: "より短く、高級感を出す、直訳寄りにするなどを依頼...",
      outputNavigation: "生成結果ナビゲーション",
      goToOutput: (index) => `結果 ${index} へ移動`,
      pinImage: (name) => `${name} を固定`,
      copyImage: (name) => `${name} をコピー`,
      downloadImage: (name) => `${name} をダウンロード`,
      pinnedImage: "固定画像",
      imageDetails: "画像詳細",
      detailsLabel: "選択中の画像詳細",
      detailRows: {
        fileName: "ファイル名",
        fileSize: "ファイルサイズ",
        type: "種類",
        resolution: "解像度",
        width: "幅",
        height: "高さ"
      }
    },
    poster: {
      backHome: "ホーム",
      eyebrow: "ポスタースタジオ",
      title: "レストランポスターを編集可能なビジュアル案として生成。",
      generate: "ポスターを生成",
      generating: "生成中",
      ariaParameters: "ポスターパラメーター",
      ariaConversation: "ポスターチャット",
      campaignInput: "キャンペーン入力",
      restaurantName: "レストラン名",
      posterHeadline: "ポスター見出し",
      uploadImage: "料理またはメニュー画像をアップロード",
      visualControls: "ビジュアル設定",
      format: "形式",
      style: "スタイル",
      audience: "対象客",
      palette: "配色",
      outputLanguage: "出力言語",
      creativeBrief: "クリエイティブ概要",
      creativeDirection: "クリエイティブ方針",
      defaults: {
        restaurantName: "ロータステーブル",
        headline: "週末のくつろぎディナー",
        offer: "週末ランチスペシャル",
        outputLanguage: "日本語",
        creativeDirection: "料理写真がはっきり見え、短い文字階層が読みやすく、QR コード用の余白も確保した上品なレストランポスターを作成してください。"
      },
      emptyTitle: "ポスターはまだ生成されていません",
      emptyText: "形式、スタイル、対象客、クリエイティブ方針を選んでドラフトを生成します。",
      composerPlaceholder: "より大胆に、すっきり、短く、温かい雰囲気になどを依頼...",
      openPoster: (title) => `${title} を開く`,
      copyPoster: (title) => `${title} をコピー`,
      downloadPoster: (title) => `${title} をダウンロード`,
      options: {
        formats: {
          "Square social post": "正方形 SNS 投稿",
          "Story poster": "ストーリーポスター",
          "A4 menu insert": "A4 メニュー差し込み",
          "Delivery banner": "デリバリーバナー"
        },
        styles: {
          "Clean editorial": "クリーンな編集風",
          "Bold launch": "大胆なローンチ",
          "Warm neighborhood": "温かい街のお店風",
          "Premium dining": "プレミアムダイニング",
          "Festival menu": "フェスティバルメニュー"
        },
        audiences: {
          "Local diners": "地元のお客様",
          Tourists: "観光客",
          "Office lunch crowd": "オフィスランチ層",
          "Family dinner": "家族の夕食",
          "Delivery customers": "デリバリー利用者"
        },
        palettes: {
          "Brand blue and cyan": "ブランドブルーとシアン",
          "Charcoal and gold": "チャコールとゴールド",
          "Fresh green and white": "フレッシュグリーンとホワイト",
          "Tomato red and cream": "トマトレッドとクリーム"
        }
      }
    }
  }),
  ko: createTranslation({
    common: {
      home: "홈",
      translate: "번역",
      poster: "포스터",
      copy: "복사",
      copied: "복사됨",
      download: "다운로드",
      close: "닫기",
      send: "보내기",
      primaryNavigation: "기본 탐색",
      promolingoHome: "PromoLingo 홈"
    },
    home: {
      eyebrow: "요식·엔터테인먼트 업장 AI 제작 데스크",
      title: "홍보 자산을 독립적이고 편집 가능한 워크플로로 제작하세요.",
      copy: "PromoLingo는 번역, 포스터, 소셜 문구 생성을 각각의 워크스페이스로 분리해, 결과물을 조정, 검토, 확대, 복사, 다운로드할 수 있게 합니다.",
      workspacesLabel: "워크스페이스",
      openWorkspace: "워크스페이스 열기",
      features: {
        translate: {
          meta: "번역 워크스페이스",
          title: "콘텐츠를 현지화",
          description: "업로드한 자료나 붙여넣은 텍스트를 시장에 맞는 번역으로 바꾸고 톤과 현지화 설정을 조정합니다."
        },
        poster: {
          meta: "포스터 생성 워크스페이스",
          title: "캠페인 포스터 생성",
          description: "업장 사진, 브랜드 방향, 레이아웃 형식, 대상 고객, 시각 프롬프트를 바탕으로 소셜용 홍보 포스터를 만듭니다."
        }
      }
    },
    translate: {
      setupTitle: "번역 설정",
      setupDescription: "원본 메뉴를 업로드하고 번역본을 사용할 시장을 선택하세요.",
      menuImage: "메뉴 이미지",
      uploadImage: "이미지 업로드",
      removeUploadedImage: "업로드한 이미지 삭제",
      uploadHelp: "메뉴 사진이나 스크린샷을 업로드해 텍스트를 추출하고 번역합니다.",
      targetLanguage: "대상 언어",
      customLanguage: "사용자 지정 언어",
      targetLimit: (max, selected) => `번역 메뉴 출력 언어는 최대 ${max}개까지 선택할 수 있습니다. 현재 ${selected}개 선택됨.`,
      targetLimitError: (selected, over, max) => `${selected}개의 대상 언어를 선택했습니다. ${max}개 제한에 맞추려면 ${over}개를 제거하세요.`,
      customMissingError: "사용자 지정 언어를 하나 이상 입력하세요. 여러 언어는 쉼표로 구분할 수 있습니다.",
      customTargetLanguage: "사용자 지정 대상 언어",
      customPlaceholder: "언어 또는 로케일 입력",
      customHelp: "특정 지역, 방언 또는 시장에 사용합니다. 여러 언어는 쉼표로 구분하세요.",
      preferences: "번역 선호도",
      defaultPrompt: "처음 방문한 고객도 요리 이름을 쉽게 이해할 수 있게 해 주세요. 설명은 간결하게 유지하고 과장 표현은 피하세요.",
      preferencesHelp: "톤, 요리명 스타일, 알레르기 표기, 설명 길이 선호를 적어 주세요.",
      generating: "생성 중",
      generate: "번역 생성",
      noImageTitle: "아직 생성된 이미지가 없습니다",
      noImageText: "메뉴 이미지를 업로드하고 대상 언어와 선호도를 선택한 뒤 미리보기를 생성하세요.",
      composerBeforeGenerate: "먼저 번역을 생성한 뒤 수정을 요청하세요...",
      composerReady: "더 짧게, 더 고급스럽게, 더 직역에 가깝게 요청하세요...",
      goToOutput: (index) => `결과 ${index}로 이동`,
      pinImage: (name) => `${name} 고정`,
      copyImage: (name) => `${name} 복사`,
      downloadImage: (name) => `${name} 다운로드`,
      pinnedImage: "고정된 이미지",
      imageDetails: "이미지 세부 정보",
      detailsLabel: "선택한 이미지 세부 정보",
      detailRows: {
        fileName: "파일 이름",
        fileSize: "파일 크기",
        type: "유형",
        resolution: "해상도",
        width: "너비",
        height: "높이"
      }
    },
    poster: {
      backHome: "홈",
      eyebrow: "포스터 스튜디오",
      title: "레스토랑 포스터를 편집 가능한 시각 콘셉트로 생성하세요.",
      generate: "포스터 생성",
      generating: "생성 중",
      campaignInput: "캠페인 입력",
      restaurantName: "레스토랑 이름",
      posterHeadline: "포스터 헤드라인",
      uploadImage: "요리 또는 메뉴 이미지 업로드",
      visualControls: "시각 설정",
      format: "형식",
      style: "스타일",
      audience: "대상 고객",
      palette: "팔레트",
      outputLanguage: "출력 언어",
      creativeBrief: "크리에이티브 브리프",
      creativeDirection: "크리에이티브 방향",
      defaults: {
        restaurantName: "로터스 테이블",
        headline: "주말 감성 다이닝",
        offer: "주말 점심 특선",
        outputLanguage: "한국어",
        creativeDirection: "선명한 음식 사진, 간결한 텍스트 구조, QR 코드를 위한 충분한 여백을 갖춘 세련된 레스토랑 포스터를 만들어 주세요."
      },
      emptyTitle: "아직 생성된 포스터가 없습니다",
      emptyText: "포스터 형식, 스타일, 대상 고객, 크리에이티브 방향을 선택한 뒤 초안을 생성하세요.",
      composerPlaceholder: "더 대담하게, 깔끔하게, 짧게, 따뜻하게 요청하세요...",
      openPoster: (title) => `${title} 열기`,
      copyPoster: (title) => `${title} 복사`,
      downloadPoster: (title) => `${title} 다운로드`
    }
  }),
  es: createTranslation({
    common: {
      home: "Inicio",
      translate: "Traducir",
      poster: "Póster",
      copy: "Copiar",
      copied: "Copiado",
      download: "Descargar",
      close: "Cerrar",
      send: "Enviar",
      primaryNavigation: "Navegación principal",
      promolingoHome: "Inicio de PromoLingo"
    },
    home: {
      eyebrow: "Mesa de producción con IA para locales de hostelería y ocio",
      title: "Crea activos promocionales como flujos separados y editables.",
      copy: "PromoLingo separa la traducción, la generación de pósters y los textos para redes para que cada resultado pueda ajustarse, revisarse, ampliarse, copiarse y descargarse.",
      workspacesLabel: "Espacios de trabajo",
      openWorkspace: "Abrir espacio",
      features: {
        translate: {
          meta: "Espacio de traducción",
          title: "Localiza tu contenido",
          description: "Convierte materiales subidos o texto pegado en traducciones listas para el mercado con controles de tono y localización."
        },
        poster: {
          meta: "Espacio de pósters",
          title: "Genera pósters de campaña",
          description: "Crea pósters listos para redes a partir de fotos de tu local, dirección de marca, formato, audiencia y prompts visuales."
        }
      }
    },
    translate: {
      setupTitle: "Configuración de traducción",
      setupDescription: "Sube un menú de origen y elige dónde se usará la versión traducida.",
      menuImage: "Imagen del menú",
      uploadImage: "Subir imagen",
      removeUploadedImage: "Eliminar imagen subida",
      uploadHelp: "Sube una foto o captura del menú para extraer y traducir el texto.",
      targetLanguage: "Idioma de destino",
      customLanguage: "Idioma personalizado",
      targetLimit: (max, selected) => `Selecciona hasta ${max} idiomas para la salida del menú traducido. ${selected} seleccionados.`,
      targetLimitError: (selected, over, max) => `Seleccionaste ${selected} idiomas de destino. Elimina ${over} para mantenerte dentro del límite de ${max}.`,
      customMissingError: "Introduce al menos un idioma personalizado. Usa comas para separar varios idiomas.",
      customTargetLanguage: "Idioma de destino personalizado",
      customPlaceholder: "Introduce un idioma o locale",
      customHelp: "Úsalo para regiones, dialectos o mercados específicos. Separa varios idiomas con comas.",
      preferences: "Preferencias de traducción",
      defaultPrompt: "Haz que los nombres de los platos sean claros para clientes primerizos. Mantén las descripciones concisas y evita exageraciones.",
      preferencesHelp: "Describe el tono, estilo de nombres, notas de alérgenos o longitud preferida.",
      generating: "Generando",
      generate: "Generar traducción",
      noImageTitle: "Aún no hay imagen generada",
      noImageText: "Sube una imagen del menú, elige el idioma de destino, añade preferencias y genera una vista previa.",
      composerBeforeGenerate: "Genera una traducción primero y luego pide cambios...",
      composerReady: "Pide una versión más corta, premium o literal...",
      goToOutput: (index) => `Ir al resultado ${index}`,
      pinImage: (name) => `Fijar ${name}`,
      copyImage: (name) => `Copiar ${name}`,
      downloadImage: (name) => `Descargar ${name}`,
      pinnedImage: "Imagen fijada",
      imageDetails: "Detalles de imagen",
      detailsLabel: "Detalles de la imagen seleccionada",
      detailRows: {
        fileName: "Nombre del archivo",
        fileSize: "Tamaño",
        type: "Tipo",
        resolution: "Resolución",
        width: "Ancho",
        height: "Alto"
      }
    },
    poster: {
      backHome: "Inicio",
      eyebrow: "Estudio de pósters",
      title: "Genera pósters de restaurante como conceptos visuales editables.",
      generate: "Generar pósters",
      generating: "Generando",
      campaignInput: "Entrada de campaña",
      restaurantName: "Nombre del restaurante",
      posterHeadline: "Título del póster",
      uploadImage: "Subir imagen de plato o menú",
      visualControls: "Controles visuales",
      format: "Formato",
      style: "Estilo",
      audience: "Audiencia",
      palette: "Paleta",
      outputLanguage: "Idioma de salida",
      creativeBrief: "Brief creativo",
      creativeDirection: "Dirección creativa",
      defaults: {
        restaurantName: "Mesa Lotus",
        headline: "Encuentro cálido de fin de semana",
        offer: "Especial de almuerzo de fin de semana",
        outputLanguage: "Español",
        creativeDirection: "Crea un póster refinado para restaurante con fotografía clara del plato, jerarquía de texto concisa y suficiente espacio libre para un código QR."
      },
      emptyTitle: "Aún no hay pósters generados",
      emptyText: "Elige formato, estilo, audiencia y dirección creativa; luego genera un borrador.",
      composerPlaceholder: "Pide una versión más audaz, limpia, corta o cálida...",
      openPoster: (title) => `Abrir ${title}`,
      copyPoster: (title) => `Copiar ${title}`,
      downloadPoster: (title) => `Descargar ${title}`
    }
  }),
  fr: createTranslation({
    common: {
      home: "Accueil",
      translate: "Traduire",
      poster: "Affiche",
      copy: "Copier",
      copied: "Copié",
      download: "Télécharger",
      close: "Fermer",
      send: "Envoyer",
      primaryNavigation: "Navigation principale",
      promolingoHome: "Accueil PromoLingo"
    },
    home: {
      eyebrow: "Poste de production IA pour établissements de restauration et de loisirs",
      title: "Créez des ressources promotionnelles dans des flux séparés et modifiables.",
      copy: "PromoLingo sépare la traduction, la génération d'affiches et les textes pour réseaux sociaux afin que chaque résultat puisse être ajusté, vérifié, agrandi, copié et téléchargé.",
      workspacesLabel: "Espaces de travail",
      openWorkspace: "Ouvrir l'espace",
      features: {
        translate: {
          meta: "Espace de traduction",
          title: "Localisez votre contenu",
          description: "Transformez les documents importés ou le texte collé en traductions prêtes pour le marché avec contrôles de ton et de localisation."
        },
        poster: {
          meta: "Espace de génération d'affiches",
          title: "Générez des affiches de campagne",
          description: "Créez des affiches prêtes pour les réseaux sociaux à partir de photos de votre établissement, de la direction de marque, du format, du public et de prompts visuels."
        }
      }
    },
    translate: {
      setupTitle: "Paramètres de traduction",
      setupDescription: "Importez un menu source et choisissez où la version traduite sera utilisée.",
      menuImage: "Image du menu",
      uploadImage: "Importer une image",
      removeUploadedImage: "Supprimer l'image importée",
      uploadHelp: "Importez une photo ou capture du menu pour extraire et traduire le texte.",
      targetLanguage: "Langue cible",
      customLanguage: "Langue personnalisée",
      targetLimit: (max, selected) => `Sélectionnez jusqu'à ${max} langues pour le menu traduit. ${selected} sélectionnées.`,
      targetLimitError: (selected, over, max) => `Vous avez sélectionné ${selected} langues cibles. Retirez-en ${over} pour rester dans la limite de ${max}.`,
      customMissingError: "Saisissez au moins une langue personnalisée. Séparez plusieurs langues par des virgules.",
      customTargetLanguage: "Langue cible personnalisée",
      customPlaceholder: "Saisir une langue ou locale",
      customHelp: "Pour des régions, dialectes ou marchés spécifiques. Séparez plusieurs langues par des virgules.",
      preferences: "Préférences de traduction",
      defaultPrompt: "Rendez les noms de plats clairs pour les nouveaux clients. Gardez des descriptions concises et évitez les promesses excessives.",
      preferencesHelp: "Décrivez le ton, le style des noms, les allergènes ou la longueur souhaitée.",
      generating: "Génération",
      generate: "Générer la traduction",
      noImageTitle: "Aucune image générée",
      noImageText: "Importez une image de menu, choisissez la langue cible, ajoutez vos préférences, puis générez un aperçu.",
      composerBeforeGenerate: "Générez d'abord une traduction, puis demandez des modifications...",
      composerReady: "Demandez une version plus courte, plus premium ou plus littérale...",
      goToOutput: (index) => `Aller au résultat ${index}`,
      pinImage: (name) => `Épingler ${name}`,
      copyImage: (name) => `Copier ${name}`,
      downloadImage: (name) => `Télécharger ${name}`,
      pinnedImage: "Image épinglée",
      imageDetails: "Détails de l'image",
      detailsLabel: "Détails de l'image sélectionnée",
      detailRows: {
        fileName: "Nom du fichier",
        fileSize: "Taille",
        type: "Type",
        resolution: "Résolution",
        width: "Largeur",
        height: "Hauteur"
      }
    },
    poster: {
      backHome: "Accueil",
      eyebrow: "Studio d'affiches",
      title: "Générez des affiches de restaurant comme concepts visuels modifiables.",
      generate: "Générer des affiches",
      generating: "Génération",
      campaignInput: "Entrée de campagne",
      restaurantName: "Nom du restaurant",
      posterHeadline: "Titre de l'affiche",
      uploadImage: "Importer une image de plat ou menu",
      visualControls: "Contrôles visuels",
      format: "Format",
      style: "Style",
      audience: "Public",
      palette: "Palette",
      outputLanguage: "Langue de sortie",
      creativeBrief: "Brief créatif",
      creativeDirection: "Direction créative",
      defaults: {
        restaurantName: "Table Lotus",
        headline: "Table chaleureuse du week-end",
        offer: "Menu déjeuner du week-end",
        outputLanguage: "Français",
        creativeDirection: "Créez une affiche de restaurant raffinée avec une photo de plat claire, une hiérarchie de texte concise et assez d'espace libre pour un QR code."
      },
      emptyTitle: "Aucune affiche générée",
      emptyText: "Choisissez le format, le style, le public et la direction créative, puis générez un brouillon.",
      composerPlaceholder: "Demandez une version plus audacieuse, nette, courte ou chaleureuse...",
      openPoster: (title) => `Ouvrir ${title}`,
      copyPoster: (title) => `Copier ${title}`,
      downloadPoster: (title) => `Télécharger ${title}`
    }
  }),
  de: createTranslation({
    common: {
      home: "Start",
      translate: "Übersetzen",
      poster: "Poster",
      copy: "Kopieren",
      copied: "Kopiert",
      download: "Herunterladen",
      close: "Schließen",
      send: "Senden",
      primaryNavigation: "Hauptnavigation",
      promolingoHome: "PromoLingo Start"
    },
    home: {
      eyebrow: "KI-Produktionsdesk für Gastronomie- und Freizeitbetriebe",
      title: "Erstellen Sie Werbe-Assets als getrennte, bearbeitbare Workflows.",
      copy: "PromoLingo trennt Übersetzung, Postergenerierung und Social-Texte in eigene Arbeitsbereiche, damit jedes Ergebnis angepasst, geprüft, vergrößert, kopiert und heruntergeladen werden kann.",
      workspacesLabel: "Arbeitsbereiche",
      openWorkspace: "Arbeitsbereich öffnen"
    },
    translate: {
      setupTitle: "Übersetzung einrichten",
      setupDescription: "Laden Sie ein Quellmenü hoch und wählen Sie, wo die übersetzte Version verwendet wird.",
      menuImage: "Menübild",
      uploadImage: "Bild hochladen",
      removeUploadedImage: "Hochgeladenes Bild entfernen",
      uploadHelp: "Laden Sie ein Menüfoto oder einen Screenshot hoch, um den Text zu extrahieren und zu übersetzen.",
      targetLanguage: "Zielsprache",
      customLanguage: "Benutzerdefinierte Sprache",
      targetLimit: (max, selected) => `Wählen Sie bis zu ${max} Sprachen für das übersetzte Menü. ${selected} ausgewählt.`,
      targetLimitError: (selected, over, max) => `Sie haben ${selected} Zielsprachen gewählt. Entfernen Sie ${over}, um innerhalb des Limits von ${max} zu bleiben.`,
      customMissingError: "Geben Sie mindestens eine benutzerdefinierte Sprache ein. Mehrere Sprachen mit Kommas trennen.",
      customTargetLanguage: "Benutzerdefinierte Zielsprache",
      customPlaceholder: "Sprache oder Locale eingeben",
      customHelp: "Für bestimmte Regionen, Dialekte oder Märkte. Mehrere Sprachen mit Kommas trennen.",
      preferences: "Übersetzungspräferenzen",
      defaultPrompt: "Machen Sie die Gerichtsnamen für Erstbesucher verständlich. Halten Sie Beschreibungen kurz und vermeiden Sie Übertreibungen.",
      preferencesHelp: "Beschreiben Sie Ton, Stil der Gerichtsnamen, Allergenhinweise oder gewünschte Länge.",
      generating: "Wird generiert",
      generate: "Übersetzung generieren",
      noImageTitle: "Noch kein Bild generiert",
      noImageText: "Laden Sie ein Menübild hoch, wählen Sie Zielsprachen und Präferenzen und generieren Sie eine Vorschau.",
      composerBeforeGenerate: "Generieren Sie zuerst eine Übersetzung und bitten Sie dann um Änderungen...",
      composerReady: "Bitten Sie um eine kürzere, hochwertigere oder wörtlichere Version..."
    },
    poster: {
      backHome: "Start",
      eyebrow: "Poster-Studio",
      title: "Erstellen Sie Restaurantposter als bearbeitbare visuelle Konzepte.",
      generate: "Poster generieren",
      generating: "Wird generiert",
      campaignInput: "Kampagneneingabe",
      restaurantName: "Restaurantname",
      posterHeadline: "Posterüberschrift",
      uploadImage: "Gericht- oder Menübild hochladen",
      visualControls: "Visuelle Einstellungen",
      format: "Format",
      style: "Stil",
      audience: "Zielgruppe",
      palette: "Palette",
      outputLanguage: "Ausgabesprache",
      creativeBrief: "Kreativbriefing",
      creativeDirection: "Kreative Richtung",
      defaults: {
        restaurantName: "Lotus Tisch",
        headline: "Gemütliches Wochenend-Dining",
        offer: "Wochenend-Lunch-Special",
        outputLanguage: "Deutsch",
        creativeDirection: "Erstellen Sie ein hochwertiges Restaurantposter mit klarer Gerichtsfotografie, prägnanter Texthierarchie und genügend Freiraum für einen QR-Code."
      },
      emptyTitle: "Noch keine Poster generiert",
      emptyText: "Wählen Sie Format, Stil, Zielgruppe und kreative Richtung und generieren Sie einen Entwurf.",
      composerPlaceholder: "Bitten Sie um eine mutigere, klarere, kürzere oder wärmere Version..."
    }
  }),
  it: createTranslation({
    common: {
      home: "Home",
      translate: "Traduci",
      poster: "Poster",
      copy: "Copia",
      copied: "Copiato",
      download: "Scarica",
      close: "Chiudi",
      send: "Invia",
      primaryNavigation: "Navigazione principale",
      promolingoHome: "Home PromoLingo"
    },
    home: {
      eyebrow: "Desk di produzione AI per locali di ristorazione e intrattenimento",
      title: "Crea asset promozionali come workflow separati e modificabili.",
      copy: "PromoLingo separa traduzione, generazione poster e testi social in workspace dedicati, così ogni output può essere regolato, revisionato, ingrandito, copiato e scaricato.",
      workspacesLabel: "Workspace",
      openWorkspace: "Apri workspace"
    },
    translate: {
      setupTitle: "Impostazioni traduzione",
      setupDescription: "Carica un menu sorgente e scegli dove verrà usata la versione tradotta.",
      menuImage: "Immagine menu",
      uploadImage: "Carica immagine",
      removeUploadedImage: "Rimuovi immagine caricata",
      uploadHelp: "Carica una foto o schermata del menu per estrarre e tradurre il testo.",
      targetLanguage: "Lingua di destinazione",
      customLanguage: "Lingua personalizzata",
      targetLimit: (max, selected) => `Seleziona fino a ${max} lingue per il menu tradotto. ${selected} selezionate.`,
      targetLimitError: (selected, over, max) => `Hai selezionato ${selected} lingue di destinazione. Rimuovine ${over} per restare nel limite di ${max}.`,
      customMissingError: "Inserisci almeno una lingua personalizzata. Usa virgole per separare più lingue.",
      customTargetLanguage: "Lingua di destinazione personalizzata",
      customPlaceholder: "Inserisci lingua o locale",
      customHelp: "Per regioni, dialetti o mercati specifici. Separa più lingue con virgole.",
      preferences: "Preferenze di traduzione",
      defaultPrompt: "Rendi chiari i nomi dei piatti per i nuovi clienti. Mantieni descrizioni concise ed evita promesse eccessive.",
      preferencesHelp: "Descrivi tono, stile dei nomi, allergeni o lunghezza preferita.",
      generating: "Generazione",
      generate: "Genera traduzione",
      noImageTitle: "Nessuna immagine generata",
      noImageText: "Carica un'immagine del menu, scegli la lingua di destinazione, aggiungi preferenze e genera un'anteprima."
    },
    poster: {
      backHome: "Home",
      eyebrow: "Studio poster",
      title: "Genera poster per ristoranti come concept visivi modificabili.",
      generate: "Genera poster",
      generating: "Generazione",
      campaignInput: "Input campagna",
      restaurantName: "Nome ristorante",
      posterHeadline: "Titolo poster",
      uploadImage: "Carica immagine piatto o menu",
      visualControls: "Controlli visivi",
      format: "Formato",
      style: "Stile",
      audience: "Pubblico",
      palette: "Palette",
      outputLanguage: "Lingua output",
      creativeBrief: "Brief creativo",
      creativeDirection: "Direzione creativa",
      defaults: {
        restaurantName: "Tavola Lotus",
        headline: "Cena accogliente del weekend",
        offer: "Speciale pranzo del weekend",
        outputLanguage: "Italiano",
        creativeDirection: "Crea un poster raffinato per ristorante con fotografia del piatto chiara, gerarchia del testo concisa e spazio sufficiente per un codice QR."
      }
    }
  }),
  pt: createTranslation({
    common: {
      home: "Início",
      translate: "Traduzir",
      poster: "Pôster",
      copy: "Copiar",
      copied: "Copiado",
      download: "Baixar",
      close: "Fechar",
      send: "Enviar",
      primaryNavigation: "Navegação principal",
      promolingoHome: "Início do PromoLingo"
    },
    home: {
      eyebrow: "Mesa de produção com IA para estabelecimentos de gastronomia e lazer",
      title: "Crie ativos promocionais como fluxos separados e editáveis.",
      copy: "O PromoLingo separa tradução, geração de pôsteres e textos para redes em workspaces próprios, para que cada saída possa ser ajustada, revisada, ampliada, copiada e baixada.",
      workspacesLabel: "Workspaces",
      openWorkspace: "Abrir workspace"
    },
    translate: {
      setupTitle: "Configuração de tradução",
      setupDescription: "Envie um menu de origem e escolha onde a versão traduzida será usada.",
      menuImage: "Imagem do menu",
      uploadImage: "Enviar imagem",
      removeUploadedImage: "Remover imagem enviada",
      uploadHelp: "Envie uma foto ou captura do menu para extrair e traduzir o texto.",
      targetLanguage: "Idioma de destino",
      customLanguage: "Idioma personalizado",
      targetLimit: (max, selected) => `Selecione até ${max} idiomas para o menu traduzido. ${selected} selecionados.`,
      targetLimitError: (selected, over, max) => `Você selecionou ${selected} idiomas de destino. Remova ${over} para ficar no limite de ${max}.`,
      customMissingError: "Insira pelo menos um idioma personalizado. Use vírgulas para separar vários idiomas.",
      customTargetLanguage: "Idioma de destino personalizado",
      customPlaceholder: "Digite um idioma ou locale",
      customHelp: "Use para regiões, dialetos ou mercados específicos. Separe vários idiomas com vírgulas.",
      preferences: "Preferências de tradução",
      defaultPrompt: "Deixe os nomes dos pratos claros para clientes de primeira viagem. Mantenha descrições concisas e evite exageros.",
      preferencesHelp: "Descreva tom, estilo dos nomes, alergênicos ou tamanho preferido.",
      generating: "Gerando",
      generate: "Gerar tradução",
      noImageTitle: "Nenhuma imagem gerada ainda",
      noImageText: "Envie uma imagem do menu, escolha o idioma de destino, adicione preferências e gere uma prévia."
    },
    poster: {
      backHome: "Início",
      eyebrow: "Estúdio de pôsteres",
      title: "Gere pôsteres de restaurante como conceitos visuais editáveis.",
      generate: "Gerar pôsteres",
      generating: "Gerando",
      campaignInput: "Entrada da campanha",
      restaurantName: "Nome do restaurante",
      posterHeadline: "Título do pôster",
      uploadImage: "Enviar imagem de prato ou menu",
      visualControls: "Controles visuais",
      format: "Formato",
      style: "Estilo",
      audience: "Público",
      palette: "Paleta",
      outputLanguage: "Idioma de saída",
      creativeBrief: "Brief criativo",
      creativeDirection: "Direção criativa",
      defaults: {
        restaurantName: "Mesa Lotus",
        headline: "Encontro acolhedor de fim de semana",
        offer: "Especial de almoço de fim de semana",
        outputLanguage: "Português",
        creativeDirection: "Crie um pôster refinado para restaurante com fotografia clara do prato, hierarquia de texto concisa e espaço suficiente para um QR code."
      }
    }
  }),
  ar: createTranslation({
    common: {
      home: "الرئيسية",
      translate: "ترجمة",
      poster: "ملصق",
      copy: "نسخ",
      copied: "تم النسخ",
      download: "تنزيل",
      close: "إغلاق",
      send: "إرسال",
      primaryNavigation: "التنقل الرئيسي",
      promolingoHome: "صفحة PromoLingo الرئيسية"
    },
    home: {
      eyebrow: "منصة إنتاج بالذكاء الاصطناعي لمنشآت الضيافة والترفيه",
      title: "أنشئ أصولك الترويجية عبر مسارات عمل مستقلة وقابلة للتحرير.",
      copy: "يفصل PromoLingo بين الترجمة وإنشاء الملصقات وكتابة منشورات التواصل الاجتماعي في مساحات عمل مستقلة، بحيث يمكن ضبط كل نتيجة ومراجعتها وتكبيرها ونسخها وتنزيلها.",
      workspacesLabel: "مساحات العمل",
      openWorkspace: "فتح مساحة العمل"
    },
    translate: {
      setupTitle: "إعداد الترجمة",
      setupDescription: "ارفع قائمة مصدر واختر السوق الذي ستستخدم فيه النسخة المترجمة.",
      menuImage: "صورة القائمة",
      uploadImage: "رفع صورة",
      removeUploadedImage: "إزالة الصورة المرفوعة",
      uploadHelp: "ارفع صورة قائمة أو لقطة شاشة لاستخراج النص وترجمته.",
      targetLanguage: "لغة الهدف",
      customLanguage: "لغة مخصصة",
      targetLimit: (max, selected) => `اختر حتى ${max} لغات لإخراج القائمة المترجمة. تم اختيار ${selected}.`,
      targetLimitError: (selected, over, max) => `لقد اخترت ${selected} لغات هدف. أزل ${over} للبقاء ضمن حد ${max}.`,
      customMissingError: "أدخل لغة مخصصة واحدة على الأقل. استخدم الفواصل للفصل بين عدة لغات.",
      customTargetLanguage: "لغة هدف مخصصة",
      customPlaceholder: "أدخل لغة أو إعدادًا محليًا",
      customHelp: "استخدم هذا لمناطق أو لهجات أو أسواق محددة. افصل عدة لغات بفواصل.",
      preferences: "تفضيلات الترجمة",
      defaultPrompt: "اجعل أسماء الأطباق واضحة للزوار الجدد. اجعل الوصف مختصرًا وتجنب المبالغة.",
      preferencesHelp: "صف النبرة أو أسلوب أسماء الأطباق أو ملاحظات الحساسية أو طول الوصف المطلوب.",
      generating: "جار الإنشاء",
      generate: "إنشاء الترجمة",
      noImageTitle: "لم يتم إنشاء أي صورة بعد",
      noImageText: "ارفع صورة القائمة، واختر لغة الهدف، وأضف تفضيلاتك، ثم أنشئ معاينة."
    },
    poster: {
      backHome: "الرئيسية",
      eyebrow: "استوديو الملصقات",
      title: "أنشئ ملصقات مطاعم كتصورات بصرية قابلة للتحرير.",
      generate: "إنشاء الملصقات",
      generating: "جار الإنشاء",
      campaignInput: "مدخلات الحملة",
      restaurantName: "اسم المطعم",
      posterHeadline: "عنوان الملصق",
      uploadImage: "رفع صورة طبق أو قائمة",
      visualControls: "إعدادات الشكل",
      format: "التنسيق",
      style: "النمط",
      audience: "الجمهور",
      palette: "لوحة الألوان",
      outputLanguage: "لغة الإخراج",
      creativeBrief: "موجز إبداعي",
      creativeDirection: "الاتجاه الإبداعي",
      defaults: {
        restaurantName: "طاولة لوتس",
        headline: "جلسة نهاية أسبوع دافئة",
        offer: "عرض غداء نهاية الأسبوع",
        outputLanguage: "العربية",
        creativeDirection: "أنشئ ملصق مطعم أنيقًا مع صورة واضحة للطبق، وتسلسل نصي موجز، ومساحة كافية لرمز QR."
      }
    }
  })
} satisfies Record<Locale, Translation>;

export function useI18n() {
  // Start from the SSR default so the first client render matches the
  // server-rendered HTML (the server has no navigator and always renders
  // `defaultLocale`). The effect below switches to the visitor's locale after
  // mount, avoiding a hydration mismatch on translated text.
  const [locale, setLocale] = useState<Locale>(defaultLocale);

  useEffect(() => {
    function updateLocale() {
      const nextLocale = readBootstrappedLocale() ?? detectLocale();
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

function createTranslation(overrides: TranslationOverrides<Translation>): Translation {
  return mergeTranslation(en, overrides);
}

function mergeTranslation<T>(base: T, overrides: unknown): T {
  if (!isRecord(base) || !isRecord(overrides)) {
    return (overrides ?? base) as T;
  }

  const merged: Record<string, unknown> = { ...base };

  Object.entries(overrides).forEach(([key, overrideValue]) => {
    if (overrideValue === undefined) {
      return;
    }

    merged[key] = mergeTranslation(base[key as keyof typeof base], overrideValue);
  });

  return merged as T;
}

function detectLocale(): Locale {
  return resolveLocale(getPrimaryBrowserLocale());
}

function readBootstrappedLocale(): Locale | null {
  if (typeof document === "undefined") {
    return null;
  }

  const locale = document.documentElement.dataset.promolingoLocale;
  return isSupportedLocale(locale) ? locale : null;
}

function syncDocumentLocale(locale: Locale) {
  if (typeof document === "undefined") {
    return;
  }

  document.documentElement.lang = getHtmlLang(locale);
  document.documentElement.dir = getTextDirection(locale);
  document.documentElement.dataset.promolingoLocale = locale;
}

function getPrimaryBrowserLocale() {
  if (typeof navigator === "undefined") {
    return undefined;
  }

  if (navigator.language) {
    return navigator.language;
  }

  if (navigator.languages?.length) {
    return navigator.languages[0];
  }

  if (typeof Intl !== "undefined") {
    return Intl.DateTimeFormat().resolvedOptions().locale || Intl.NumberFormat().resolvedOptions().locale;
  }

  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
