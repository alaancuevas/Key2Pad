{
  "targets": [
    {
      "target_name": "key2pad_native",
      "cflags!": ["-fno-exceptions"],
      "cflags_cc!": ["-fno-exceptions"],
      "sources": [
        "src/native/addon.cpp",
        "src/native/keyboard_interceptor.cpp",
        "src/native/keyboard_enumerator.cpp",
        "src/native/translator_engine.cpp",
        "src/native/virtual_controller.cpp"
      ],
      "include_dirs": [
        "<!@(node -p \"require('node-addon-api').include\")",
        "src/native",
        "vendor/ViGEmClient/include"
      ],
      "libraries": [
        "-luser32",
        "-lsetupapi",
        "-lhid",
        "<(module_root_dir)/vendor/ViGEmClient/build/Release/ViGEmClient.lib"
      ],
      "defines": [
        "NAPI_DISABLE_CPP_EXCEPTIONS",
        "NODE_ADDON_API_DISABLE_DEPRECATED"
      ],
      "msvs_settings": {
        "VCCLCompilerTool": {
          "WarningLevel": 4,
          "AdditionalOptions": ["/std:c++20", "/fp:precise"]
        }
      },
      "conditions": [
        ["OS=='win'", {
          "defines": ["WIN32_LEAN_AND_MEAN", "NOMINMAX"]
        }]
      ]
    }
  ]
}
