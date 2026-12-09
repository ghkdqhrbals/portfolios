require 'addressable/uri'
require 'cgi'

module ArchiveThumbnail
  module_function

  # Stored paths are site-relative so the same archive works at / and /portfolios/.
  def resolve(source, page, site)
    return unless source.is_a?(String) && !source.strip.empty?

    uri = Addressable::URI.parse(CGI.unescapeHTML(source.strip))
    return uri.normalize.to_s if uri.host && [nil, 'https', 'http'].include?(uri.scheme)
    return if uri.scheme || uri.path.to_s.empty?

    [page.url.sub(%r{/?\z}, '/'), File.dirname("/#{page.path}") + '/'].each do |directory|
      path = Addressable::URI.unencode_component(uri.path)
      absolute = File.expand_path(path, directory)
      next unless File.file?(site.in_source_dir(absolute))

      uri.path = absolute
      return uri.normalize.to_s
    end
    nil
  rescue Addressable::URI::InvalidURIError, ArgumentError
    nil
  end

  def find(page, site, markdown)
    image = page.data['image']
    image = image['path'] if image.is_a?(Hash)
    [image, page.data['thumbnail']].each do |source|
      result = resolve(source, page, site)
      return result if result
    end

    return unless page.content.match?(/!\[|<img\b/i)

    # Expand the site's image-path idiom before Markdown parses the destination.
    content = page.content.gsub(/\{\{\s*(['"])(.*?)\1\s*\|\s*relative_url\s*\}\}/, '\2')
    html = markdown.convert(content).gsub(/<!--.*?-->/m, '')
    html.scan(/<img\b[^>]*?\ssrc\s*=\s*(["'])(.*?)\1/im) do |_, source|
      result = resolve(source, page, site)
      return result if result
    end
    nil
  end
end

Jekyll::Hooks.register :site, :post_read do |site|
  markdown = site.find_converter_instance(Jekyll::Converters::Markdown)
  site.pages.each do |page|
    next unless page.path.start_with?('docs/')
    next unless page.data['date'] || (page.data['parent'] && !page.data['has_children'])
    next if page.data['thumbnail'] == false

    page.data['archive_thumbnail'] = ArchiveThumbnail.find(page, site, markdown)
  end
end
