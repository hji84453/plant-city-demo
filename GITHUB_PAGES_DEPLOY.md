# GitHub Pages 部署说明

这份仓库已经配置好 GitHub Pages 自动部署。你只需要把它上传到 GitHub，然后在仓库设置里启用 Pages 的 GitHub Actions 发布源。

## 1. 上传仓库

在 GitHub 新建一个仓库，例如：

```text
plant-city-demo
```

把本目录里的所有文件上传到这个仓库。推荐上传到 `main` 分支。

不要上传这些目录或文件：

- `node_modules/`
- `dist/`
- `submission/`
- `unused/`
- `.DS_Store`

本包已经不包含这些内容。

## 2. 启用 GitHub Pages

进入 GitHub 仓库页面：

```text
Settings -> Pages
```

在 `Build and deployment` 里：

```text
Source: GitHub Actions
```

保存后，GitHub 会使用 `.github/workflows/deploy.yml` 自动构建和发布。

## 3. 查看部署进度

进入：

```text
Actions -> Deploy to GitHub Pages
```

等待最新一次运行变成绿色。

## 4. 打开游戏地址

如果你的 GitHub 用户名是：

```text
your-name
```

仓库名是：

```text
plant-city-demo
```

发布地址通常是：

```text
https://your-name.github.io/plant-city-demo/
```

如果 Actions 页面显示了 `github-pages` 环境，也可以直接点进去打开最终地址。

## 5. 路径说明

这个仓库的 `vite.config.ts` 会在 GitHub Actions 中自动读取仓库名，并把构建路径设置为：

```text
/<仓库名>/
```

所以普通项目页 `https://用户名.github.io/仓库名/` 不需要手动改配置。

如果你创建的是用户主页仓库，例如：

```text
your-name.github.io
```

构建路径会自动使用 `/`。
